const databaseName = 'oemulator-files';
const storeName = 'iso-images';
let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('На этом устройстве недоступно хранилище файлов.'));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Не удалось открыть хранилище ISO-файлов.'));
    request.onblocked = () => reject(new Error('Хранилище ISO занято другой операцией.'));
  });
  return databasePromise;
}

function runTransaction(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => void,
  failureMessage: string,
): Promise<void> {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    operation(transaction.objectStore(storeName));
    transaction.oncomplete = () => resolve();
    const rejectTransaction = () => {
      const message = transaction.error?.name === 'QuotaExceededError'
        ? 'На устройстве недостаточно места для этого ISO-файла.'
        : failureMessage;
      reject(new Error(message));
    };
    transaction.onerror = rejectTransaction;
    transaction.onabort = rejectTransaction;
  }));
}

export function saveIsoFile(id: string, file: Blob): Promise<void> {
  return runTransaction(
    'readwrite',
    (store) => { store.put(file, id); },
    'Не удалось сохранить содержимое ISO-файла.',
  );
}

export function deleteIsoFile(id: string): Promise<void> {
  return runTransaction(
    'readwrite',
    (store) => { store.delete(id); },
    'Не удалось удалить ISO-файл из локального хранилища.',
  );
}

export function clearIsoFiles(): Promise<void> {
  return runTransaction(
    'readwrite',
    (store) => { store.clear(); },
    'Не удалось очистить хранилище ISO-файлов.',
  );
}

export function loadIsoFile(id: string): Promise<Blob | undefined> {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(id);
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : undefined);
    request.onerror = () => reject(new Error('Не удалось прочитать сохранённый ISO-файл.'));
  }));
}
