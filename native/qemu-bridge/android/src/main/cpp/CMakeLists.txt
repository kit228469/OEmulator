cmake_minimum_required(VERSION 3.22.1)
project(OEmulatorQemuBridge LANGUAGES CXX)

add_library(qemu_bridge SHARED qemu_bridge.cpp)
target_include_directories(qemu_bridge PRIVATE ${CMAKE_ANDROID_NDK}/sysroot/usr/include)
target_compile_features(qemu_bridge PRIVATE cxx_std_17)
target_link_libraries(qemu_bridge PRIVATE log)
