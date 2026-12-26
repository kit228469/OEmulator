#include <jni.h>

#include <android/log.h>
#include <fcntl.h>
#include <signal.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

#include <cerrno>
#include <cstring>
#include <map>
#include <mutex>
#include <string>
#include <vector>

namespace {

constexpr const char* kTag = "OEmulatorQemu";

struct VmContext {
  std::string vmId;
  std::string operatingSystem;
  int cpuCount = 2;
  long memoryMiB = 4096;
  long diskSizeGiB = 32;
  std::string diskImagePath;
  std::string installerIsoPath;
};

struct RuntimeContext {
  std::string appDataPath;
  std::string cachePath;
  std::string nativeLibraryPath;
  std::string abi;
  std::string qemuBinary;
  std::string error;
  std::map<std::string, VmContext> vms;
  std::map<std::string, pid_t> processes;
};

std::mutex g_runtimeMutex;
std::map<jlong, RuntimeContext*> g_runtimes;
jlong g_nextHandle = 1;

bool fileExecutable(const std::string& path) {
  return access(path.c_str(), X_OK) == 0;
}

std::string findQemuBinary(const RuntimeContext& runtime) {
  const char* target = runtime.abi == "arm64-v8a"
      ? "qemu-system-aarch64"
      : "qemu-system-x86_64";
  std::vector<std::string> names = {
      "lib" + std::string(target) + ".so",
      target,
  };
  std::string underscoreName = target;
  for (char& character : underscoreName) {
    if (character == '-') character = '_';
  }
  names.push_back("lib" + underscoreName + ".so");
  std::vector<std::string> roots = {
      runtime.nativeLibraryPath,
      runtime.appDataPath + "/bin",
      runtime.appDataPath,
  };
  for (const auto& root : roots) {
    for (const auto& name : names) {
      const std::string path = root + "/" + name;
      if (fileExecutable(path)) return path;
    }
  }
  return {};
}

std::string getStringField(JNIEnv* env, jobject object, jclass type, const char* name) {
  jfieldID field = env->GetFieldID(type, name, "Ljava/lang/String;");
  if (!field) return {};
  auto value = reinterpret_cast<jstring>(env->GetObjectField(object, field));
  if (!value) return {};
  const char* chars = env->GetStringUTFChars(value, nullptr);
  std::string result(chars ? chars : "");
  env->ReleaseStringUTFChars(value, chars);
  return result;
}

jlong initializeRuntime(JNIEnv* env, jstring appData, jstring cache, jstring nativeLib, jstring abi) {
  const char* appChars = env->GetStringUTFChars(appData, nullptr);
  const char* cacheChars = env->GetStringUTFChars(cache, nullptr);
  const char* nativeChars = env->GetStringUTFChars(nativeLib, nullptr);
  const char* abiChars = env->GetStringUTFChars(abi, nullptr);

  auto* runtime = new RuntimeContext();
  runtime->appDataPath = appChars ? appChars : "";
  runtime->cachePath = cacheChars ? cacheChars : "";
  runtime->nativeLibraryPath = nativeChars ? nativeChars : "";
  runtime->abi = abiChars ? abiChars : "";

  env->ReleaseStringUTFChars(appData, appChars);
  env->ReleaseStringUTFChars(cache, cacheChars);
  env->ReleaseStringUTFChars(nativeLib, nativeChars);
  env->ReleaseStringUTFChars(abi, abiChars);

  mkdir(runtime->appDataPath.c_str(), 0700);
  mkdir((runtime->appDataPath + "/disks").c_str(), 0700);
  mkdir((runtime->appDataPath + "/isos").c_str(), 0700);
  mkdir((runtime->appDataPath + "/logs").c_str(), 0700);

  if (runtime->abi != "arm64-v8a" && runtime->abi != "x86_64") {
    runtime->error = "Неподдерживаемая ABI Android: " + runtime->abi;
  } else {
    runtime->qemuBinary = findQemuBinary(*runtime);
    if (runtime->qemuBinary.empty()) {
      runtime->error =
          "Исполняемый QEMU для ABI " + runtime->abi +
          " не найден в приложении. Реальная среда ещё не собрана.";
    }
  }

  std::lock_guard<std::mutex> lock(g_runtimeMutex);
  jlong handle = g_nextHandle++;
  g_runtimes[handle] = runtime;
  __android_log_print(ANDROID_LOG_INFO, kTag, "runtime initialize: %s",
                      runtime->error.empty() ? "qemu found" : runtime->error.c_str());
  return handle;
}

RuntimeContext* getRuntime(jlong handle) {
  std::lock_guard<std::mutex> lock(g_runtimeMutex);
  auto found = g_runtimes.find(handle);
  return found == g_runtimes.end() ? nullptr : found->second;
}

bool createSparseDisk(const std::string& path, long sizeGiB) {
  if (sizeGiB < 1 || sizeGiB > 2048) return false;
  int fd = open(path.c_str(), O_CREAT | O_WRONLY, 0600);
  if (fd < 0) return false;
  const off_t size = static_cast<off_t>(sizeGiB) * 1024LL * 1024LL * 1024LL;
  bool ok = ftruncate(fd, size) == 0;
  close(fd);
  return ok;
}

}  // namespace

extern "C" {

JNIEXPORT jlong JNICALL
Java_com_oemulator_qemubridge_QemuNative_initialize(JNIEnv* env, jobject,
                                                     jstring appDataPath,
                                                     jstring cachePath,
                                                     jstring nativeLibraryPath,
                                                     jstring abi) {
  return initializeRuntime(env, appDataPath, cachePath, nativeLibraryPath, abi);
}

JNIEXPORT jboolean JNICALL
Java_com_oemulator_qemubridge_QemuNative_configureVm(JNIEnv* env, jobject,
                                                     jlong handle,
                                                     jobject configuration) {
  RuntimeContext* runtime = getRuntime(handle);
  if (!runtime || runtime->qemuBinary.empty()) {
    return JNI_FALSE;
  }

  jclass type = env->GetObjectClass(configuration);
  const std::string vmId = getStringField(env, configuration, type, "vmId");
  const std::string os = getStringField(env, configuration, type, "operatingSystem");
  const std::string disk = getStringField(env, configuration, type, "diskImagePath");
  const std::string iso = getStringField(env, configuration, type, "installerIsoPath");

  jfieldID cpuField = env->GetFieldID(type, "cpuCount", "I");
  jfieldID memoryField = env->GetFieldID(type, "memoryMiB", "J");
  jfieldID diskSizeField = env->GetFieldID(type, "diskSizeGiB", "J");
  int cpu = cpuField ? env->GetIntField(configuration, cpuField) : 2;
  jlong memory = memoryField ? env->GetLongField(configuration, memoryField) : 4096;
  jlong diskSize = diskSizeField ? env->GetLongField(configuration, diskSizeField) : 32;

  if (vmId.empty() || cpu < 1 || memory < 512) return JNI_FALSE;
  VmContext vm;
  vm.vmId = vmId;
  vm.operatingSystem = os;
  vm.cpuCount = cpu;
  vm.memoryMiB = memory;
  vm.diskSizeGiB = diskSize;
  vm.diskImagePath = disk;
  vm.installerIsoPath = iso;
  std::lock_guard<std::mutex> lock(g_runtimeMutex);
  runtime->vms[vmId] = vm;
  return JNI_TRUE;
}

JNIEXPORT jboolean JNICALL
Java_com_oemulator_qemubridge_QemuNative_startVm(JNIEnv* env, jobject,
                                                  jlong handle,
                                                  jstring vmIdString) {
  RuntimeContext* runtime = getRuntime(handle);
  if (!runtime || runtime->qemuBinary.empty()) return JNI_FALSE;

  const char* vmChars = env->GetStringUTFChars(vmIdString, nullptr);
  const std::string vmId(vmChars ? vmChars : "");
  env->ReleaseStringUTFChars(vmIdString, vmChars);

  VmContext vm;
  {
    std::lock_guard<std::mutex> lock(g_runtimeMutex);
    auto found = runtime->vms.find(vmId);
    if (found == runtime->vms.end()) return JNI_FALSE;
    vm = found->second;
  }

  if (!vm.diskImagePath.empty()) {
    struct stat diskStat {};
    if (stat(vm.diskImagePath.c_str(), &diskStat) != 0 &&
        !createSparseDisk(vm.diskImagePath, vm.diskSizeGiB)) {
      runtime->error = "Не удалось создать файл виртуального диска.";
      return JNI_FALSE;
    }
  }

  const std::string logPath = runtime->appDataPath + "/logs/" + vmId + ".log";
  pid_t pid = fork();
  if (pid < 0) {
    runtime->error = "Не удалось создать процесс QEMU.";
    return JNI_FALSE;
  }
  if (pid == 0) {
    int logFd = open(logPath.c_str(), O_CREAT | O_WRONLY | O_TRUNC, 0600);
    if (logFd >= 0) {
      dup2(logFd, STDOUT_FILENO);
      dup2(logFd, STDERR_FILENO);
      close(logFd);
    }
    setsid();

    std::vector<std::string> arguments = {
        runtime->qemuBinary,
        "-accel", "tcg,thread=multi",
        "-machine", "virt",
        "-cpu", "max",
        "-m", std::to_string(vm.memoryMiB),
        "-smp", std::to_string(vm.cpuCount),
        "-display", "none",
        "-vnc", "127.0.0.1:0",
        "-no-reboot",
    };
    if (!vm.diskImagePath.empty()) {
      arguments.push_back("-drive");
      arguments.push_back("file=" + vm.diskImagePath + ",format=raw,if=virtio");
    }
    if (!vm.installerIsoPath.empty()) {
      arguments.push_back("-cdrom");
      arguments.push_back(vm.installerIsoPath);
      arguments.push_back("-boot");
      arguments.push_back("order=d");
    }

    std::vector<char*> argv;
    argv.reserve(arguments.size() + 1);
    for (auto& argument : arguments) argv.push_back(argument.data());
    argv.push_back(nullptr);
    execv(argv[0], argv.data());
    _exit(127);
  }

  {
    std::lock_guard<std::mutex> lock(g_runtimeMutex);
    runtime->processes[vmId] = pid;
  }
  runtime->error.clear();
  __android_log_print(ANDROID_LOG_INFO, kTag, "started QEMU pid=%d vm=%s", pid, vmId.c_str());
  return JNI_TRUE;
}

JNIEXPORT jboolean JNICALL
Java_com_oemulator_qemubridge_QemuNative_stopVm(JNIEnv* env, jobject,
                                                 jlong handle,
                                                 jstring vmIdString) {
  RuntimeContext* runtime = getRuntime(handle);
  if (!runtime) return JNI_FALSE;
  const char* vmChars = env->GetStringUTFChars(vmIdString, nullptr);
  const std::string vmId(vmChars ? vmChars : "");
  env->ReleaseStringUTFChars(vmIdString, vmChars);

  std::lock_guard<std::mutex> lock(g_runtimeMutex);
  auto found = runtime->processes.find(vmId);
  if (found == runtime->processes.end()) return JNI_FALSE;
  bool stopped = kill(found->second, SIGTERM) == 0;
  if (stopped) waitpid(found->second, nullptr, WNOHANG);
  return stopped ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jint JNICALL
Java_com_oemulator_qemubridge_QemuNative_nativeGetVmStatus(JNIEnv* env, jobject,
                                                            jlong handle,
                                                            jstring vmIdString) {
  RuntimeContext* runtime = getRuntime(handle);
  if (!runtime) return -1;
  const char* vmChars = env->GetStringUTFChars(vmIdString, nullptr);
  const std::string vmId(vmChars ? vmChars : "");
  env->ReleaseStringUTFChars(vmIdString, vmChars);

  std::lock_guard<std::mutex> lock(g_runtimeMutex);
  auto found = runtime->processes.find(vmId);
  if (found == runtime->processes.end()) return 0;
  int status = 0;
  pid_t result = waitpid(found->second, &status, WNOHANG);
  if (result == found->second) {
    runtime->processes.erase(found);
    return 4;
  }
  if (result < 0) return 4;
  if (kill(found->second, 0) == 0) return 2;
  return 0;
}

JNIEXPORT jboolean JNICALL
Java_com_oemulator_qemubridge_QemuNative_createDiskImage(JNIEnv* env, jobject,
                                                          jlong handle,
                                                          jstring pathString,
                                                          jlong sizeGiB,
                                                          jstring) {
  RuntimeContext* runtime = getRuntime(handle);
  if (!runtime) return JNI_FALSE;
  const char* pathChars = env->GetStringUTFChars(pathString, nullptr);
  std::string path(pathChars ? pathChars : "");
  env->ReleaseStringUTFChars(pathString, pathChars);
  return createSparseDisk(path, static_cast<long>(sizeGiB)) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_oemulator_qemubridge_QemuNative_deleteDiskImage(JNIEnv* env, jobject,
                                                          jlong handle,
                                                          jstring pathString) {
  RuntimeContext* runtime = getRuntime(handle);
  if (!runtime) return JNI_FALSE;
  const char* pathChars = env->GetStringUTFChars(pathString, nullptr);
  std::string path(pathChars ? pathChars : "");
  env->ReleaseStringUTFChars(pathString, pathChars);
  return unlink(path.c_str()) == 0 ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_oemulator_qemubridge_QemuNative_attachDisplay(JNIEnv*, jobject,
                                                        jlong, jstring, jobject) {
  return JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_oemulator_qemubridge_QemuNative_detachDisplay(JNIEnv*, jobject,
                                                        jlong, jstring) {
  return JNI_FALSE;
}

JNIEXPORT jstring JNICALL
Java_com_oemulator_qemubridge_QemuNative_getRuntimeError(JNIEnv* env, jobject,
                                                          jlong handle) {
  RuntimeContext* runtime = getRuntime(handle);
  const std::string error = runtime ? runtime->error : "Нативная среда не инициализирована.";
  return env->NewStringUTF(error.c_str());
}

}  // extern "C"
