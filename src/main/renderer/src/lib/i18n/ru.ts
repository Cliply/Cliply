import type { Key } from "./en"

/**
 * the same strings in russian
 *
 * `Record<Key, string>` rather than a loose object: a key that english has and
 * this file does not is a compile error, and a key here that english dropped is
 * one too. product names stay latin - YouTube, TikTok, Pinterest, cookies.
 */
export const ru: Record<Key, string> = {
  "media.open": "форматировать файл",
  "media.dropHint": "или перетащите видео / аудио сюда",
  "media.opening": "проверяем файл…",
  "media.return": "вернуться к форматированию",
  "media.cancel": "отмена",
  "media.back": "к загрузчику",
  "media.title": "форматирование медиа",
  "media.formatAction": "формат",
  "media.empty": "перетащите видео или аудиофайл",
  "media.emptyBody": "меняйте формат, сжимайте для discord и почты, извлекайте mp3, wav и flac, обрезайте клипы и создавайте чёткие gif локально.",
  "media.dropCardTitle": "форматирование медиа",
  "media.dropLabel": "нажмите или перетащите файл",
  "media.dropSub": "конвертация, сжатие, обрезка, извлечение аудио и gif",
  "media.browseFile": "выбрать файл",
  "media.dropActive": "отпустите файл",
  "media.change": "другой файл",
  "media.close": "закрыть файл",
  "media.dropOverlay": "отпустите, чтобы открыть файл",
  "media.preview": "предпросмотр",
  "media.player": "проигрыватель файла",
  "media.audioPreview": "аудиофайл готов к конвертации или обрезке",
  "media.loading": "загружаем предпросмотр…",
  "media.ready": "готово",
  "media.playing": "воспроизведение",
  "media.seeking": "перемотка…",
  "media.ended": "воспроизведение завершено",
  "media.previewUnavailable": "предпросмотр этого кодека недоступен. конвертация, сжатие и извлечение аудио всё равно работают.",
  "media.expired": "доступ к предпросмотру истёк. перезагрузите плеер.",
  "media.retryPreview": "перезагрузить",
  "media.duration": "длительность",
  "media.unknown": "неизвестно",
  "media.size": "размер",
  "media.container": "формат",

  "media.trimRange": "обрезка клипа",
  "media.trimFull": "весь файл",
  "media.trimReset": "сбросить",
  "media.trimStart": "начало",
  "media.trimEnd": "конец",
  "media.setStart": "от плеера",
  "media.setEnd": "до плеера",
  "media.inShort": "вх",
  "media.outShort": "вых",
  "media.playSelection": "проиграть участок",
  "media.pauseSelection": "пауза",

  "media.tabConvert": "формат",
  "media.tabCompress": "сжатие",
  "media.tabAudio": "аудио",
  "media.tabGif": "gif",

  "media.convertIntro": "смена формата видео или мгновенное копирование без потери качества.",
  "media.compressIntro": "уменьшение видео под нужный лимит мб или сбалансированное сжатие.",
  "media.audioIntro": "извлечение или конвертация звука в универсальные форматы.",
  "media.gifIntro": "чёткий gif с адаптивной палитрой 256 цветов из выбранного фрагмента.",

  "media.outputFormat": "выходной формат",
  "media.preset.mp4": "mp4 (универсальный h.264)",
  "media.preset.mp4Detail": "работает везде · x, discord, quicktime, windows",
  "media.preset.hevc": "mp4 (эффективный hevc)",
  "media.preset.hevcDetail": "меньший размер · apple и современные устройства",
  "media.preset.av1": "mp4 (современный av1)",
  "media.preset.av1Detail": "высокое сжатие · svt-av1",
  "media.preset.webm": "webm (vp9 + opus)",
  "media.preset.webmDetail": "для веба и браузеров",
  "media.preset.prores": "mov (apple prores 422)",
  "media.preset.proresDetail": "для монтажа · davinci resolve, premiere, final cut",
  "media.preset.mkv": "mkv (быстрый ремукс)",
  "media.preset.mkvDetail": "исходные потоки в контейнере matroska",
  "media.preset.mov": "mov (quicktime)",
  "media.preset.movDetail": "контейнер quicktime",

  "media.maxResolution": "разрешение",
  "media.maxFps": "частота кадров",
  "media.keepOriginal": "оригинал",
  "media.muteAudio": "удалить звук (без аудио)",
  "media.instantCopyBadge": "мгновенное копирование · без перекодирования",
  "media.transcodeBadge": "аппаратное ускорение gpu при поддержке",

  "media.autoQuality": "авто-сжатие",
  "media.exactSize": "точный размер",
  "media.targetSize": "целевой размер",
  "media.qualityLight": "лёгкое",
  "media.qualityLightSub": "~на 30% меньше",
  "media.qualityMax": "макс",
  "media.qualityMaxSub": "~на 70% меньше",
  "media.size10": "10 мб",
  "media.size25": "25 мб",
  "media.size50": "50 мб",
  "media.sizeBalanced": "баланс",
  "media.sizeBalancedSub": "~вдвое меньше",
  "media.customSizePlaceholder": "свой",
  "media.customSizeUnit": "мб",
  "media.customSizeLabel": "свой размер в мб",
  "media.targetTooSmallForLength": "минимум {min} мб для такой длины",
  "media.targetLargerThanSource": "файл уже {size}",
  "media.compressAlreadySmall": "уже {size} · баланс аккуратно сожмёт файл",
  "media.compressRangeHint": "доступно от {min} до {max} мб",
  "media.compressMinHint": "минимум {min} мб для такой длины",
  "media.compressBalancedBadge": "авто {height}p · {fps} к/с · аппаратное ускорение gpu",
  "media.compressEstimate": "авто {height}p · {fps} к/с · ~{kbps} кбит/с · ~{size}",
  "media.compressLowBitrate": "длинный ролик для {mb} мб. обрежьте фрагмент или выберите больший размер для лучшей чёткости.",

  "media.audioFormatLabel": "формат аудио",
  "media.audio.mp3": "mp3 (320 кбит/с)",
  "media.audio.m4a": "m4a (aac 256 кбит/с)",
  "media.audio.wav": "wav (без потерь 16-бит pcm)",
  "media.audio.flac": "flac (сжатие без потерь)",
  "media.audio.opus": "opus (160 кбит/с)",
  "media.selectAudio": "исходная аудиодорожка",
  "media.noAudio": "в этом файле нет аудиодорожки.",

  "media.gifQuality": "качество gif",
  "media.gif.crisp": "чёткий (540p · 15 кадр/с)",
  "media.gif.compact": "компактный (360p · 12 кадр/с)",
  "media.gif.hd": "hd (720p · 20 кадр/с)",
  "media.gifLongWarning": "фрагмент длиннее 20 с. короткие клипы дают более лёгкие gif.",
  "media.gifTooLongWarning": "обрежьте клип до 2 минут для создания gif.",

  "media.exportCtaConvert": "экспортировать {ext}",
  "media.exportCtaCompress": "сжать и сохранить mp4",
  "media.exportCtaAudio": "экспортировать {ext}",
  "media.exportCtaGif": "создать gif",
  "media.videoRequiredNotice": "это аудиофайл. используйте вкладку «аудио» для конвертации или обрезки.",

  "media.exportStatus": "локальный экспорт",
  "media.exportProgress": "прогресс экспорта",
  "media.exportReserved": "подготовка экспорта…",
  "media.exportRunning": "обработка медиа…",
  "media.exportValidating": "проверка файла…",
  "media.exportPublishing": "сохранение файла…",
  "media.exportStopping": "остановка…",
  "media.exportCompleted": "сохранено",
  "media.exportCancelled": "экспорт отменён",
  "media.exportFailed": "ошибка экспорта",
  "media.exportInterrupted": "предыдущий экспорт прерван",
  "media.cancelExport": "стоп",
  "media.dismissStatus": "скрыть",
  "media.revealOutput": "показать в папке",
  "media.dragToApp": "перетащите файл в discord, slack или редактор",
  "media.etaRemaining": "осталось ~{seconds} с",
  "media.sizeSaved": "{before} → {after} (-{percent}%)",
  "media.sizeResult": "{after}",
  "media.exportFailureHelp": "проверьте исходный файл, права доступа и свободное место на диске.",

  "media.error.AUDIO_UNSUPPORTED": "в этом файле нет поддерживаемой аудиодорожки.",
  "media.error.VIDEO_REQUIRED": "для этого формата нужна видеодорожка. выберите формат аудио.",
  "media.error.FORMAT_DURATION_UNKNOWN": "неизвестна длительность файла, обработка невозможна.",
  "media.error.TRIM_RANGE": "выберите участок не короче 0,1 секунды в пределах файла.",
  "media.error.GIF_TOO_LONG": "длина gif ограничена 2 минутами. сначала обрежьте фрагмент покороче.",
  "media.error.FFMPEG_MISSING": "не найден ffmpeg. переустановите cliply.",
  "media.error.DOWNLOAD_FILE_MISSING": "скачанный файл был перемещён или удалён. откройте файл вручную.",
  "media.error.OUTPUT_PATH": "выберите локальную папку и сохраните указанное расширение.",
  "media.error.OUTPUT_EXISTS": "такой файл уже существует. выберите другое имя.",
  "media.error.OUTPUT_SPACE": "недостаточно свободного места на диске.",
  "media.error.OUTPUT_INVALID": "итоговый файл не прошёл проверку и не был сохранён.",
  "media.error.OUTPUT_CHANGED": "сохранённый файл был перемещён или изменён.",
  "media.error.EXPORT_BUSY": "другой экспорт уже выполняется. дождитесь завершения или остановите его.",
  "media.error.EXPORT_FAILED": "не удалось выполнить экспорт. проверьте исходный файл и права записи.",
  "media.error.EXPORT_CANCELLED": "экспорт отменён.",
  "media.error.EXPORT_TIMEOUT": "превышено допустимое время экспорта.",
  "media.error.EXPORT_STUCK": "процесс ffmpeg ещё завершается. подождите немного.",
  "media.error.EXPORT_CLEANUP": "не удалось автоматически удалить временный файл экспорта.",
  "media.error.EXPORT_INTERRUPTED": "предыдущий экспорт был прерван, временный файл очищен.",
  "media.error.PLAN_EXPIRED": "план экспорта устарел. нажмите экспорт снова.",
  "media.error.JOB_UNKNOWN": "этот экспорт больше недоступен.",
  "media.error.SOURCE_CHANGED": "исходный файл изменился на диске. откройте его заново.",
  "media.error.SOURCE_INVALID": "выберите обычный локальный медиафайл.",
  "media.error.PROBE_MISSING": "ffprobe недоступен в этой сборке.",
  "media.error.PROBE_TIMEOUT": "время проверки файла истекло.",
  "hero.tagline": "скачивайте без лишних хлопот",
  "hero.cookieHint": "не качается? попробуйте cookies",
  "hero.footerFree":
    "cliply бесплатный и с открытым кодом. его поддерживает один человек.",
  "hero.footerUseful": "если пригодился,",
  "hero.donate": "угостите его кофе",
  "hero.updateCheckFailed": "проверка не удалась",
  "hero.updateCheckFailedBody": "не удалось проверить обновления",

  "menu.about": "о приложении",
  "menu.feedback": "отзыв",
  "menu.update": "обновить",
  "menu.donate": "поддержать",
  "menu.github": "github",

  "dock.label": "режим работы",
  "dock.downloader": "скачать",
  "dock.downloaderHint": "youtube · tiktok · instagram · pinterest",
  "dock.formatter": "формат",
  "dock.formatterHint": "конвертация · сжатие · аудио · обрезка · gif",
  "dock.feedback": "отзыв",
  "dock.feedbackLabel": "поделиться идеей или сообщить об ошибке",
  "dock.feedbackType": "тип отзыва",
  "dock.feedbackPlaceholder": "поделитесь идеей или опишите проблему…",
  "dock.feedbackIdea": "идея",
  "dock.feedbackBug": "баг",
  "dock.feedbackSend": "отправить",
  "dock.feedbackClose": "закрыть отзыв",
  "dock.feedbackSentTitle": "черновик готов на github",
  "dock.feedbackSentDesc":
    "текст также скопирован в буфер обмена. отправьте его в браузере.",

  "url.placeholder": "вставьте ссылку на видео...",
  "url.youtubePlaceholder": "вставьте ссылку на видео или плейлист...",
  "url.replacePlaceholder": "вставьте другую ссылку...",
  "url.loading": "\u{1F40B} получаем информацию о видео",
  "url.loaded": "информация о видео загружена",
  "url.selectFolder": "выбрать папку",
  "url.platform": "платформа",
  "url.pickerBusy": "дождитесь обработки текущей ссылки",
  "url.youtubeHelper": "поддерживаются видео, shorts и ",
  "url.youtubeHelperPlaylists": "плейлисты",
  "url.youtubeHelperRest": " с youtube.com и youtu.be",
  "url.pinterestHelper":
    "поддерживаются ссылки pin.it и pinterest.com/pin, любой домен страны",
  "url.instagramHelper":
    "публичные reels и публикации с видео",
  "error.instagramUrl": "неверная ссылка на instagram",
  "validation.instagramRequired": "введите ссылку на instagram",
  "validation.instagramInvalid":
    "вставьте ссылку на reels или видео в instagram",
  "card.instagramSubtitle":
    "лучшее качество автоматически",
  "card.unknownDuration": "длительность неизвестна",
  "thumb.instagramViewOn": "открыть в instagram",
  "thumb.instagramOpenFailed": "не удалось открыть ссылку instagram",
  "url.tiktokHelper":
    "поддерживаются ссылки tiktok.com/@user/video/ID, vm.tiktok.com и vt.tiktok.com",

  "playlist.loaded": "плейлист загружен",
  "playlist.infoFailed": "не удалось получить информацию о плейлисте",

  // «видео» does not decline, so its three forms are the same word. they are
  // spelled out anyway, so every counted sentence here reads the same way and
  // nobody has to work out which ones were shortcuts
  "playlist.videoCount": "{n} видео|{n} видео|{n} видео",
  "playlist.showingFirst": "показаны первые {listed} из {count} видео",
  "playlist.totalHours": "всего {hours} ч {minutes} мин",
  "playlist.totalMinutes": "всего {minutes} мин",

  "playlist.selectAll": "выбрать все",
  "playlist.selectNone": "снять все",
  // russian puts the verb first, which is the reason the count line is one key
  // rather than a number with words glued around it
  "playlist.selectedCount": "выбрано {n} из {total}",
  "playlist.perVideoStatus": "статус по видео",
  "playlist.badgeDone": "готово {n}",
  "playlist.badgeDownloading": "скачивается {n}",

  "playlist.rowSaved": "сохранено",
  "playlist.rowSavedAt": "сохранено · {height}p",
  "playlist.rowReused": "уже скачано",
  "playlist.rowNotSaved": "не сохранено",
  "playlist.rowQueued": "в очереди",
  "playlist.rowStopping": "останавливаем",
  "playlist.rowUnavailable": "недоступно",

  "playlist.tabVideo": "видео",
  "playlist.qualityHeading": "качество",
  "playlist.qualityPlaceholder": "выберите ограничение качества...",
  "playlist.ceilingLabel": "до {limit}",
  "playlist.ceilingHelper":
    "каждое видео сохраняется в MP4 в лучшем качестве до {limit}, с оригинальным звуком.",
  "playlist.videoIntro":
    "одно качество на весь плейлист. видео и звук объединяются автоматически.",
  "playlist.audioIntro": "звук из каждого выбранного видео, в одном формате.",
  "playlist.audioNote":
    "каждое видео сохраняется целиком, в выбранном выше формате.",
  "playlist.pickVideosFirst": "сначала выберите видео",
  "playlist.pickTracksFirst": "сначала выберите дорожки",
  "playlist.downloadVideos":
    "скачать {n} видео|скачать {n} видео|скачать {n} видео",
  "playlist.downloadTracks":
    "скачать {n} дорожку|скачать {n} дорожки|скачать {n} дорожек",

  "playlist.starting": "начинаем скачивание плейлиста...",
  "playlist.videoOf": "видео {current} из {total}",
  "playlist.thisVideo": "это видео",
  "playlist.cancelRemaining": "остановить остальные",
  "playlist.cancelKeepsHint":
    "уже сохранённые видео остаются. следующий запуск их пропустит.",

  "playlist.completed": "плейлист скачан",
  "playlist.finished": "скачивание плейлиста завершено",
  "playlist.cancelled": "скачивание плейлиста отменено",
  "playlist.cancelledToast":
    "уже сохранённые видео остаются. повторный запуск их пропустит.",
  "playlist.cancelledHint":
    "уже сохранённые видео остаются. следующий запуск продолжит с того же места.",
  "playlist.failed": "не удалось скачать плейлист",
  "playlist.summarySaved":
    "сохранено {saved} из {n} видео|сохранено {saved} из {n} видео|сохранено {saved} из {n} видео",
  "playlist.summaryReused": "уже скачано {n}",
  "playlist.summarySkipped": "пропущено {n}",
  "playlist.notSavedOne": "не сохранено: {names}.",
  "playlist.notSavedMany": "не сохранено {n} видео: {names}.",
  "playlist.quotedName": "«{title}»",
  "playlist.andMore": "ещё {n}",
  "playlist.listJoin": "{items} и {last}",
  // english says the same thing for one and for many; russian declines the
  // noun, so it spells all three forms out
  "playlist.retryFailed":
    "повторить {n} загрузку|повторить {n} загрузки|повторить {n} загрузок",
  "playlist.downloadAgain": "скачать всё заново",
  "playlist.pickAgain": "выбрать видео заново",

  "playlist.errorNoPlaylist": "сначала загрузите плейлист.",
  "playlist.errorNoId": "по этой ссылке нет плейлиста, который можно скачать.",
  "playlist.errorNoSelection": "выберите хотя бы одно видео.",
  "playlist.errorBusy": "плейлист уже скачивается.",

  "mixedLink.title": "это видео из плейлиста",
  "mixedLink.videoChoice": "только это видео",
  "mixedLink.videoHint": "то, которое открывает ссылка",
  // "все 1 видео" is what agreement gets you at 1 and 21. naming the scope
  // and then the count sidesteps it: the phrase is the same in all three
  // forms, and the number is a number rather than something to agree with
  "mixedLink.playlistChoice":
    "весь плейлист: {n} видео|весь плейлист: {n} видео|весь плейлист: {n} видео",
  "mixedLink.playlistFirst": "первые {n} видео",
  "mixedLink.playlistHint": "открыть плейлист",

  "error.imageNotVideo": "это изображение, а не видео",
  "error.imageNotVideoDesc": "скачивать можно только видео",
  "error.youtubeUrl": "неверная ссылка на YouTube",
  "error.pinterestUrl": "неверная ссылка на Pinterest",
  "error.tiktokUrl": "неверная ссылка на TikTok",
  "error.unavailable": "это видео недоступно для скачивания",
  "error.infoFailed": "не удалось получить информацию о видео",
  "error.tiktokBlocked": "TikTok заблокировал запрос, попробуйте через минуту",

  "validation.youtubeRequired": "введите ссылку на YouTube",
  "validation.youtubeInvalid": "введите корректную ссылку на YouTube",
  "validation.pinterestRequired": "введите ссылку на Pinterest",
  "validation.pinterestInvalid": "введите корректную ссылку на Pinterest",
  "validation.tiktokRequired": "введите ссылку на TikTok",
  "validation.tiktokInvalid": "введите корректную ссылку на TikTok",

  "theme.toggle": "переключить тему",

  "folder.updated": "папка для загрузок обновлена",
  "folder.updateFailed": "не удалось изменить папку для загрузок",

  // cookies are counted, not the file holding them, and the word stays latin
  // and undeclined - so all three forms are the same one
  "cookies.count": "{n} cookies|{n} cookies|{n} cookies",
  "cookies.title": "cookies для YouTube",
  "cookies.description":
    "YouTube иногда решает, что этот компьютер похож на бота, обычно из-за вашей сети, а не из-за ваших действий. файл с cookies из вашего браузера убеждает его в обратном.",
  "cookies.privacy":
    "вы входите в YouTube в своём браузере, а не в cliply. всё остаётся на этом устройстве, мы ничего никуда не загружаем, и вы можете удалить это в любой момент.",
  "cookies.ytdlpCredit": "это стандартный способ, который рекомендует yt-dlp.",
  "cookies.readGuide": "читать инструкцию",
  "cookies.signedIn": "вы вошли",
  "cookies.howTo": "вот как их импортировать",
  "cookies.stillHere": "ваш файл на месте",
  "cookies.stillHereRest":
    ", он просто перестал работать. ничего не удалено. сделайте свежий экспорт и импортируйте его поверх.",
  "cookies.importedToday": "импортировано сегодня",
  "cookies.importedYesterday": "импортировано вчера",
  "cookies.importedDaysAgo":
    "импортировано {n} день назад|импортировано {n} дня назад|импортировано {n} дней назад",

  "cookies.step1": "установите",
  "cookies.step1or": "(chrome) или",
  "cookies.step1firefox": "(firefox)",
  "cookies.step2": "откройте YouTube в браузере и войдите",
  "cookies.step2note":
    "используйте запасной аккаунт, если он есть. YouTube иногда блокирует аккаунты, замеченные за использованием загрузчиков.",
  "cookies.step3": "в этой же вкладке откройте",
  "cookies.step3note":
    "так вкладка окажется там, где YouTube не выдаёт новые cookies.",
  "cookies.copyHint": "нажмите, чтобы скопировать",
  "cookies.copied": "скопировано, вставьте туда",
  "cookies.step4": "нажмите на значок расширения и выберите",
  "cookies.step4export": "export",
  "cookies.step4note":
    "он рядом с адресной строкой, иногда под значком пазла. сохранит .txt в папку загрузок.",
  "cookies.step5": "закройте эту вкладку YouTube",
  "cookies.step5note":
    "YouTube обновляет cookies в открытых вкладках, и каждое обновление старит ваш экспорт. именно закрытая вкладка продлевает им жизнь.",
  "cookies.step6": "импортируйте этот файл здесь",

  "cookies.importing": "импортируем…",
  "cookies.replace": "заменить…",
  "cookies.tryAgain": "ещё раз…",
  "cookies.import": "импортировать cookies…",
  "cookies.testing": "проверяем…",
  "cookies.test": "проверить",
  "cookies.remove": "удалить",

  "cookies.footerSignedIn":
    "YouTube со временем их меняет. когда это случится, cliply скажет об этом прямо здесь.",
  "cookies.footer":
    "ничего отсюда никуда не отправляется. файл уходит только в YouTube и только с вашего компьютера.",

  "cookies.imported": "cookies импортированы",
  "cookies.importedDesc": "теперь YouTube будет считать, что вы вошли.",
  "cookies.notSignedIn": "импортировано, но вход не выполнен",
  "cookies.notSignedInDesc": "с этими cookies вход не выполняется.",
  "cookies.importFailed": "не удалось импортировать этот файл",
  "cookies.importFailedDesc": "не удалось импортировать cookies",
  "cookies.turnedDown": "YouTube их не принял",
  "cookies.lookFine": "с cookies всё в порядке",
  "cookies.notUsable": "cookies не подходят",
  "cookies.testFailed": "не удалось проверить cookies",
  "cookies.removeFailed": "не удалось удалить cookies",
  "cookies.removeFailedDesc": "они всё ещё на этом компьютере.",
  "cookies.copyFailed": "не удалось скопировать",
  "cookies.copyFailedDesc":
    "введите youtube.com/robots.txt в этой вкладке вручную.",

  "toast.overwhelmed": "мы перегружены",
  "toast.openFolder": "открыть папку",
  "toast.report": "сообщить",
  "toast.fixWithCookies": "исправить через cookies",
  "toast.botCookies": "обычно помогает вход через запасной аккаунт.",
  "toast.botGeneric": "сайт просит подтвердить, что мы не боты.",

  "download.startingAudio": "начинаем скачивание аудио...",
  "download.startingVideo": "начинаем скачивание видео...",
  "download.audioProgress": "скачиваем аудио... {percent}%",
  "download.videoProgress": "скачиваем видео... {percent}%",
  "download.audioCompleted": "аудио скачано",
  "download.videoCompleted": "видео скачано",
  "download.saved": "сохранено: {filename}",
  "download.audioFailed": "не удалось скачать аудио",
  "download.videoFailed": "не удалось скачать видео",
  "download.failed": "не удалось скачать",
  "download.wentWrong":
    "что-то пошло не так. вы можете отправить нам подробности.",
  "download.startFailed": "не удалось начать скачивание: {message}",
  "download.cancelled": "скачивание отменено",
  "download.audioCancelled": "скачивание аудио отменено",
  "download.videoCancelled": "скачивание видео отменено",
  "download.complete": "скачивание завершено",
  "download.video": "скачать видео",
  "download.audio": "скачать аудио",
  "download.inProgress": "скачивание...",
  "download.mergeHint": "видео и аудио объединятся автоматически",
  "download.audioHint": "аудио будет скачано в выбранном формате и диапазоне",

  "downloads.title": "загрузки",
  "downloads.toggle": "показать загрузки",
  // the label under the number, in the three forms russian counts in: «1
  // медиафайл скачан», «2 медиафайла скачано», «5 медиафайлов скачано». the
  // number itself is drawn above it, so the label carries no {n}
  "downloads.mediaDownloaded":
    "медиафайл скачан|медиафайла скачано|медиафайлов скачано",
  "downloads.clearHistory": "очистить историю",
  // «здесь пока ничего нет» over «пока пусто»: the panel's other lines are
  // sentences rather than labels, and this one sits alone in the middle of it
  "downloads.nothingToShow": "здесь пока ничего нет",
  "downloads.untitled": "без названия",
  "downloads.queued": "в очереди",
  "downloads.cancelled": "отменено",
  "downloads.interrupted": "прервано",
  "downloads.itemsProgress": "{done} из {total}",
  "downloads.retry": "повторить",
  "downloads.retryUnavailable":
    "об этой загрузке сохранилось слишком мало, чтобы начать её заново",
  "downloads.retryFailed": "не удалось запустить загрузку заново",

  "card.tabVideo": "видео",
  "card.tabAudio": "только аудио",
  "card.videoIntro": "скачивание видео с подходящей аудиодорожкой",
  "card.audioIntro": "извлечение аудио из видео в выбранном диапазоне",
  "card.summary": "параметры загрузки",
  "card.uploader": "автор:",
  "card.duration": "длительность:",
  "card.size": "размер:",
  "card.format": "формат:",
  "card.language": "язык:",
  "card.timeRange": "диапазон:",
  // the row sits beside a video icon and a "1080p MP4" value, so the noun the
  // english label repeats is not needed to read it
  "card.videoQuality": "качество:",
  "card.audioTrack": "дорожка:",
  "card.bestAvailable": "лучшая доступная",
  "card.preciseCut": "точная обрезка:",
  "card.enabled": "включено",
  "card.disabled": "выключено",
  "card.preciseCutHint":
    "выключите для быстрой загрузки, но обрезка будет менее точной",
  "card.pinterestSubtitle": "лучшее доступное качество, файл MP4.",
  "card.tiktokSubtitle":
    "лучшее доступное качество, файл MP4. без водяного знака.",

  "dropdown.videoQuality": "качество видео",
  "dropdown.videoQualityPlaceholder": "выберите качество...",
  "dropdown.audioFormat": "формат аудио",
  "dropdown.audioFormatPlaceholder": "выберите формат...",
  "dropdown.audioLanguage": "язык дорожки",
  "dropdown.audioLanguagePlaceholder": "выберите язык дорожки...",
  "dropdown.selected": "выбрано:",
  "dropdown.plusBestAudio": "+ лучшее аудио",
  "dropdown.original": "оригинал",
  "dropdown.noVideoStreams":
    "по этой ссылке нет видео, только аудио. вкладка «только аудио» всё равно работает.",

  "format.mp3": "MP3",
  "format.m4a": "M4A",
  "format.mp3Detail": "с конвертацией · играет везде",
  "format.m4aDetail": "AAC · с конвертацией",
  // "source quality" is what the row's own label already says, and the detail
  // shares a line with it - so the russian drops it rather than wrap
  "format.originalDetail": "без перекодирования · обычно WEBM/Opus",

  "time.selection": "выбор диапазона",
  "time.range": "диапазон времени",
  "time.start": "начало",
  "time.end": "конец",
  "time.selectedDuration": "длительность:",
  "time.helper": "формат MM:SS или HH:MM:SS. максимум: {max}",
  "time.helperShort": "формат: MM:SS или HH:MM:SS • максимум: {max}",
  "time.invalid": "неверный диапазон",
  "time.startNegative": "начало не может быть отрицательным",
  "time.endExceeds": "конец выходит за длительность видео",
  "time.endBeforeStart": "конец должен быть позже начала",

  "media.video": "видео",
  "media.audio": "аудио",
  "progress.downloading": "скачивание {label}",
  "progress.processing": "обработка {label}",
  "progress.startingUp": "запускаем",
  "progress.queued": "ждёт своей очереди",
  "progress.trimming": "при обрезке прогресс не показывается",
  "progress.stop": "стоп",
  "progress.stopTitle": "остановить загрузку",
  "progress.working": "идёт работа",

  "community.homePrompt": "есть идея для cliply?",
  "community.homeLink": "давайте обсудим в discord",
  "feedback.title": "сделаем cliply лучше",
  "feedback.subtitle": "помощь, идеи и планы на будущее.",
  "feedback.cta": "в discord",
  "feedback.donate": "угостить кофе",
  "feedback.alternative": "оставить отзыв",

  "layout.downloadsAt": "загрузки сохраняются в",
  "layout.concurrentNote":
    "можно качать несколько файлов сразу, скорость при этом может падать.",

  "thumb.unavailable": "превью недоступно",
  "thumb.viewOn": "открыть в {name}",
  "thumb.openFailed": "не удалось открыть ссылку {name}",
  "player.cantDisplay": "не удаётся показать видео",

  "update.available": "доступно обновление",
  "update.macManual": "версию {version} на mac нужно скачать вручную",
  "update.macManualDesc": "скачайте установщик dmg, чтобы обновить cliply.",
  "update.debManualDesc": "скачайте пакет deb, чтобы установить обновление.",
  "update.download": "скачать",
  "update.downloadDmg": "скачать dmg",
  "update.downloadDeb": "скачать deb",
  "update.releaseNotes": "что нового",
  "update.downloadingTitle": "скачиваем обновление",
  "update.autoDownloading": "версия {version} скачивается в фоне автоматически",
  "update.readyToDownload": "версия {version} готова к скачиванию",
  "update.upToDate": "у вас последняя версия",
  "update.upToDateDesc": "новее пока нет",
  "update.progress": "скачиваем обновление · {percent}%",
  "update.inBackground": "скачиваем в фоне...",
  "update.readyToInstallToast": "обновление готово",
  "update.downloadedDesc":
    "установится само при выходе, или перезапустите сейчас.",
  "update.deferredDesc":
    "установится автоматически после завершения текущей задачи при закрытии cliply.",
  "update.installNow": "перезапустить и обновить",
  "update.checking": "проверяем обновления...",
  "update.error": "ошибка обновления",
  "update.preparing": "готовим скачивание...",
  "update.preparingDesc": "запускаем скачивание обновления",
  "update.started": "скачивание началось",
  "update.startedDesc":
    "обновление скачивается в фоне. приложением можно пользоваться дальше.",
  "update.downloadFailed": "не удалось скачать",
  "update.downloadFailedDesc": "не удалось скачать обновление",
  "update.checkConnection": "попробуйте ещё раз или проверьте подключение",
  "update.installing": "устанавливаем обновление...",
  "update.installingDesc":
    "приложение закроется и откроется уже с новой версией",
  "update.installFailed": "не удалось установить",
  "update.installFailedDesc": "попробуйте скачать обновление ещё раз",

  "update.cardDownloading": "скачиваем обновление",
  "update.cardProgress": "v{version} · {percent}%",
  "update.cardReady": "обновление готово",
  "update.cardReadyDesc": "v{version} готова к установке",
  "update.installRestart": "перезапустить и обновить",
  "update.tryAgain": "попробовать ещё раз",
  "update.importantUpdates": "проверить важные обновления",

  "update.macDesc":
    "скачайте установщик dmg напрямую, чтобы обновить cliply.",
  "update.newVersion": "доступна новая версия cliply.",
  "update.version": "v{version}",
  "update.released": "вышла {date}",
  "update.later": "позже",
  "update.dismiss": "скрыть",
  "update.learnWhy": "почему",
  "update.downloadFromGithub": "скачать с github",
  "update.downloadUpdate": "скачать обновление",
  "update.readyToInstall": "обновление готово",
  "update.readyToInstallDesc":
    "обновление скачано и применится при перезапуске.",
  "update.whenReady": "установим, когда будете готовы",

  "report.title": "сообщить о проблеме",
  "report.description":
    "откроется заполненный черновик обращения на GitHub в вашем браузере. посмотрите его там и опубликуйте, когда будете готовы.",
  "report.whatWentWrong": "что пошло не так",
  "report.yourSetup": "ваша система, приложим как есть",
  "report.technicalDetails": "технические детали, которые мы приложим",
  "report.show": "показать",
  "report.notes": "что вы делали, когда это случилось?",
  "report.notesPlaceholder": "необязательно, но так мы найдём причину быстрее.",
  // present tense keeps the line the same for everyone: "скачивал" would pick a
  // gender the app has no way of knowing
  "report.includeLink": "приложить ссылку, которую я скачиваю",
  "report.notNow": "не сейчас",
  "report.openOnGithub": "открыть на GitHub",
  "report.opening": "открываем GitHub",
  "report.trimmed":
    "мы обрезали логи, чтобы всё поместилось. полный отчёт скопирован в буфер обмена.",
  "report.reviewIt": "проверьте заполненное обращение и отправьте его.",
  "report.browserFailed": "не удалось открыть браузер",
  "report.browserFailedDesc":
    "полный отчёт в буфере обмена. вставьте его на github.com/Cliply/Cliply/issues/new",

  // english needs no plural here - main's milestones are all well past one -
  // but russian picks a form for every number, so all three are spelled out
  "support.title":
    "это уже {n} загрузка|это уже {n} загрузки|это уже {n} загрузок",
  "support.description":
    "cliply бесплатный, без рекламы и без слежки. его делает и поддерживает один человек в свободное время, в основном вопреки тому, что YouTube нарочно всё меняет.",
  "support.ask": "если он сэкономил вам время, кофе поможет.",
  "support.decline": "нет, спасибо"
}

/**
 * main's error wording, in russian, keyed by the taxonomy category it carries
 *
 * main stays english on purpose - its sentences feed logs, analytics and issue
 * bodies that maintainers read - so the translation is an overlay here, applied
 * only to the toast the user reads. one entry per key of `ERROR_METADATA` and
 * `TERMINAL_ERRORS` in `src/main/services/ytdlp/errors.js`; a category with no
 * entry keeps main's english, which is the right failure mode for a code this
 * file has not caught up with yet.
 *
 * a few entries are keyed by a `wordingCode` instead, for the failures main
 * words more precisely than their category does. `RECORDS_UNWRITABLE` is one:
 * it is a PERMISSION_ERROR, and the permission entry below tells the reader to
 * choose another download folder, which does nothing about a folder inside
 * cliply's own app data.
 */
export const ruErrors: Partial<
  Record<string, { message: string; suggestion: string }>
> = {
  BOT_DETECTION: {
    message: "YouTube просит подтвердить, что вы не бот.",
    suggestion: "импортируйте cookies YouTube в настройках и попробуйте снова."
  },
  VIDEO_UNAVAILABLE: {
    message: "это видео недоступно для скачивания.",
    suggestion:
      "возможно, оно приватное, с возрастным ограничением или удалено."
  },
  LOGIN_REQUIRED: {
    message: "для видео нужен вход или доступ ограничен.",
    suggestion:
      "попробуйте другое публичное видео."
  },
  UNSUPPORTED_COLLECTION: {
    message: "карусели instagram не поддерживаются.",
    suggestion:
      "вставьте ссылку на reels или одно видео."
  },
  NOT_A_VIDEO: {
    message: "по этой ссылке нет видео.",
    suggestion: "cliply скачивает видео, попробуйте ссылку, где оно есть."
  },
  GEO_BLOCKED: {
    message: "это видео недоступно в вашей стране.",
    suggestion: "автор ограничил, где его можно смотреть."
  },
  EXTRACTION_FAILED: {
    message: "YouTube что-то изменил, и загрузчику нужно это догнать.",
    suggestion: "обычно помогает обновление загрузчика."
  },
  NETWORK_ERROR: {
    message: "сеть прервала скачивание.",
    suggestion: "проверьте подключение и попробуйте снова."
  },
  HTTP_FORBIDDEN: {
    message: "сайт отказал в доступе к загрузке (HTTP 403).",
    suggestion:
      "откройте ссылку заново. если ошибка повторяется, проверьте, что видео воспроизводится в браузере."
  },
  RATE_LIMITED: {
    message: "YouTube временно ограничивает это устройство.",
    suggestion: "подождите несколько минут перед следующей попыткой."
  },
  DISK_FULL: {
    message: "на диске не хватает места для этой загрузки.",
    suggestion: "освободите место и попробуйте снова."
  },
  PERMISSION_ERROR: {
    message: "не получается записать в папку загрузок.",
    suggestion: "проверьте права доступа или выберите другую папку."
  },
  // the same category, a different folder: this one is cliply's own, and no
  // choice the user makes about the download folder touches it
  RECORDS_UNWRITABLE: {
    message: "cliply не смог подготовить запись об этой загрузке.",
    suggestion:
      "проверьте права доступа к папке с данными cliply и попробуйте снова."
  },
  PATH_ERROR: {
    message: "не удалось записать по этому пути.",
    suggestion: "выберите другую папку для загрузок или путь покороче."
  },
  JS_RUNTIME_MISSING: {
    message: "не хватает компонента, который нужен загрузчику.",
    suggestion: "переустановите cliply."
  },
  FFMPEG_MISSING: {
    message: "видеообработчик отсутствует.",
    suggestion: "переустановите cliply."
  },
  FFMPEG_AV_BLOCKED: {
    message: "антивирус остановил видеообработчик.",
    suggestion: "разрешите cliply в антивирусе и попробуйте снова."
  },
  FFMPEG_CORRUPT_STREAM: {
    message: "видеопоток оказался повреждён.",
    suggestion: "попробуйте другое качество."
  },
  FFMPEG_ERROR: {
    message: "что-то пошло не так при обработке видео.",
    suggestion: "попробуйте ещё раз."
  },
  CANCELLED: {
    message: "скачивание отменено.",
    suggestion: "начните его заново, когда будете готовы."
  },
  STALLED: {
    message: "скачивание перестало отвечать.",
    suggestion: "проверьте подключение и попробуйте снова."
  },
  ENGINE_MISSING: {
    message: "движок загрузчика отсутствует.",
    suggestion:
      "перезапустите cliply, а если это повторяется, переустановите его."
  },
  DOWNLOAD_FAILED: {
    message: "не удалось скачать.",
    suggestion: "попробуйте ещё раз."
  }
}

// These categories also describe YouTube failures; preserve their existing words
// unless the caller knows it is displaying an Instagram error.
export const ruInstagramErrors: typeof ruErrors = {
  EXTRACTION_FAILED: {
    message: "instagram изменился. обновите загрузчик.",
    suggestion: "обычно помогает обновление загрузчика."
  },
  RATE_LIMITED: {
    message: "instagram ограничивает запросы. попробуйте позже.",
    suggestion: "подождите несколько минут перед следующей попыткой."
  }
}

/**
 * main's cookie sentences, in russian, keyed by the stable code beside them
 *
 * the same overlay as `ruErrors`, for the three places main words a cookie
 * verdict: the import refusals thrown by `cookie-manager.js`, the jar problems
 * (`JAR_*`) listed in `ipc/cookie-problems.js` and the probe notes (`PROBE_*`)
 * composed in `ipc-handlers.js`.
 *
 * two of main's notes interpolate a value - the probe's own error text, and how
 * many test videos were down - and the code arrives without it. Both say
 * nothing a russian reader can act on, so the translation drops them rather
 * than widening the ipc payload to carry them across.
 */
export const ruCodes: Partial<Record<string, string>> = {
  "LOCAL_AUDIO_UNSUPPORTED": "в этом файле нет поддерживаемой аудиодорожки.",
  "LOCAL_VIDEO_REQUIRED": "для этого формата нужна видеодорожка. выберите формат аудио.",
  "LOCAL_FORMAT_DURATION_UNKNOWN": "неизвестна длительность файла, обработка невозможна.",
  "LOCAL_TRIM_RANGE": "выберите участок не короче 0,1 секунды в пределах файла.",
  "LOCAL_GIF_TOO_LONG": "длина gif ограничена 2 минутами. сначала обрежьте фрагмент покороче.",
  "LOCAL_FFMPEG_MISSING": "не найден ffmpeg. переустановите cliply.",
  "LOCAL_DOWNLOAD_FILE_MISSING": "скачанный файл был перемещён или удалён. откройте файл вручную.",
  "LOCAL_OUTPUT_PATH": "выберите локальную папку и указанное расширение файла.",
  "LOCAL_OUTPUT_EXISTS": "такой файл уже существует. выберите другое имя: существующие файлы не заменяются.",
  "LOCAL_OUTPUT_SPACE": "недостаточно места. освободите место или выберите другую папку.",
  "LOCAL_OUTPUT_INVALID": "экспортированный файл не прошёл проверку. итоговый файл не создан.",
  "LOCAL_OUTPUT_CHANGED": "готовый файл перемещён или изменён. найдите его в папке назначения.",
  "LOCAL_EXPORT_BUSY": "другой экспорт или выбор папки ещё выполняется. завершите или отмените его перед сменой файла.",
  "LOCAL_EXPORT_FAILED": "не удалось выполнить экспорт. проверьте исходный файл и права записи.",
  "LOCAL_EXPORT_CANCELLED": "экспорт отменён.",
  "LOCAL_EXPORT_TIMEOUT": "превышено время экспорта.",
  "LOCAL_EXPORT_STUCK": "вспомогательный процесс ещё не остановился. пока он записывает файл, установка и выход заблокированы.",
  "LOCAL_EXPORT_CLEANUP": "не удалось безопасно удалить временный файл. проверьте папку назначения и повторите попытку.",
  "LOCAL_EXPORT_INTERRUPTED": "предыдущий экспорт прерван. временный файл удалён.",
  "LOCAL_PLAN_EXPIRED": "план экспорта устарел. выберите место сохранения снова.",
  "LOCAL_JOB_UNKNOWN": "этот экспорт больше недоступен.",

  "LOCAL_PROBE_MISSING": "для чтения локальных файлов нужен ffprobe. в этой сборке его пока нет. загрузки по-прежнему доступны.",
  "LOCAL_PROBE_FAILED": "не удалось прочитать файл. выберите самостоятельный видео- или аудиофайл.",
  "LOCAL_PROBE_JSON": "ffprobe вернул некорректные данные.",
  "LOCAL_PROBE_LIMIT": "объём данных файла превышает предел проверки.",
  "LOCAL_PROBE_TIMEOUT": "время проверки файла истекло.",
  "LOCAL_PROBE_STUCK": "ffprobe ещё не остановился. дождитесь завершения процесса.",
  "LOCAL_CANCELLED": "проверка файла отменена.",
  "LOCAL_BUSY": "другая проверка файла ещё выполняется.",
  "LOCAL_CLOSED": "проверка локальных файлов завершается.",
  "LOCAL_SOURCE_INVALID": "выберите обычный локальный файл, а не папку или сетевой адрес.",
  "LOCAL_SOURCE_CHANGED": "исходный файл изменён или недоступен. откройте его снова.",
  "LOCAL_SOURCE_UNKNOWN": "файл больше не открыт. откройте его снова.",
  "LOCAL_PREVIEW_HOST": "для предпросмотра требуется защищённое окно приложения.",
  "LOCAL_PREVIEW_UNAVAILABLE": "предпросмотр этого файла недоступен.",
  "LOCAL_FORBIDDEN": "локальные медиаинструменты доступны только из окна приложения.",
  "LOCAL_REQUEST_INVALID": "некорректный запрос к локальным медиаинструментам.",

  COOKIES_FILE_EMPTY: "этот файл пустой.",
  COOKIES_MALFORMED:
    "этот файл с cookies испорчен. колонка домена расходится с собственным флагом поддомена, поэтому yt-dlp отвергает его целиком. сделайте свежий экспорт вместо правки вручную.",
  COOKIES_EMPTY:
    "в этом файле нет cookies. экспортируйте cookies.txt расширением и выберите именно его.",
  COOKIES_NOT_YOUTUBE:
    "в файле есть cookies, но ни одного от YouTube. экспортируйте cookies.txt, находясь на youtube.com.",
  COOKIES_TOO_BIG:
    "этот файл слишком большой для экспорта cookies. выберите cookies.txt, который сохранило расширение.",
  COOKIES_JSON:
    "это json, а не cookies.txt в формате netscape. экспортируйте именно cookies.txt.",

  JAR_MALFORMED: "файл испорчен, сделайте свежий экспорт вместо правки вручную",
  JAR_NOT_COOKIE_FILE: "это не файл cookies.txt, экспортируйте его заново",
  JAR_NOTHING_IMPORTED: "пока ничего не импортировано",
  JAR_NO_YOUTUBE: "в файле нет cookies от YouTube",
  JAR_EXPIRED: "ваши cookies истекли, сделайте свежий экспорт",
  JAR_SESSION_ENDED:
    "YouTube завершил эту сессию, экспортируйте cookies заново",
  JAR_NEVER_SIGNED_IN:
    "эти cookies не из сессии со входом, сначала войдите, потом экспортируйте",
  JAR_UNUSABLE: "нет пригодных cookies от YouTube",

  PROBE_PASSED:
    "скачивание сработало с вашими cookies. само по себе это не доказывает, что YouTube их принял.",
  PROBE_EMPTY: "тестовое видео вернулось пустым.",
  PROBE_REJECTED:
    "YouTube всё равно просит подтвердить, что мы не боты, хотя ваши cookies отправлены, значит они истекли или не принимаются.",
  PROBE_UNREACHABLE:
    "не удалось связаться с YouTube, поэтому cookies остались непроверенными.",
  PROBE_FAILED: "тест не удалось завершить.",
  PROBE_TARGETS_DOWN:
    "все наши тестовые видео сейчас недоступны, так что это ничего не говорит о ваших cookies."
}
