// Small status panel inside wardrobe maintenance; no preview images or large JSON copies.
export function renderWardrobeStorageStatus(root, storage, migrate) {
    root.className = 'sw-storage-status';
    root.innerHTML = '<strong>Хранение картинок нарядов</strong><div class="sw-storage-message"></div><small>Новые картинки сохраняются в user/images/silly_wardrobe/. Старые картинки переносятся только по кнопке ниже: без сжатия, с резервной копией настроек и проверкой каждого файла. После перезапуска продолжить перенос можно этой же кнопкой.</small><small class="sw-storage-backup"></small><button type="button" class="menu_button">Перенести картинки в файлы</button>';
    const button = root.querySelector('button');
    const unsubscribe = storage.subscribe(state => {
        if (!root.isConnected) return;
        root.querySelector('.sw-storage-message').textContent = state.running
            ? `Перенос: ${state.processed}/${state.total}. Готово: ${state.migrated}. Ошибок: ${state.failed}.`
            : state.remaining ? `В настройках осталось встроенных картинок: ${state.remaining}.${state.error ? ' ' + state.error : ''}`
                : `Встроенных картинок нет: в настройках хранятся только ссылки.${state.error ? ' ' + state.error : ''}`;
        root.querySelector('.sw-storage-backup').textContent = state.backup ? `Снимок настроек: ${state.backup}` : '';
        button.disabled = state.running || !state.remaining;
        button.textContent = state.running ? 'Перенос выполняется…' : state.remaining
            ? (state.error ? 'Повторить перенос' : 'Перенести картинки в файлы') : 'Перенос не требуется';
    });
    button.onclick = () => { Promise.resolve(migrate()).catch(error => { root.querySelector('.sw-storage-message').textContent = String(error.message || error); }); };
    return unsubscribe;
}
