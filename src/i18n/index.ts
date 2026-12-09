import type { MoveClassification } from '../core/types';

export interface Translations {
  appName: string;
  pageTitle: string;
  brandSub: string;
  tabs: {
    review: string;
    analysis: string;
  };
  header: {
    gamesBtn: string;
    lessonsBtn: string;
    settingsBtn: string;
    freeAnalysis: string;
    positionAnalysis: string;
    sampleTag: string;
    whiteToMove: string;
    blackToMove: string;
    minSuffix: string;
  };
  cls: Record<MoveClassification, { label: string; short: string }>;
  review: {
    accuracy: string;
    gameRating: string;
    phasesTitle: string;
    phaseOpening: string;
    phaseMiddlegame: string;
    phaseEndgame: string;
    startGuided: string;
    resumeGuided: string;
    noKeyMoments: string;
    keyMomentsTitle: string;
    tallyTitle: string;
    whiteBlack: string;
    evalGraphTitle: string;
    analyzingProgress: string;
    analyzingBy: string;
    freeBoardIntro: string;
    editPosition: string;
    anotherGame: string;
    reviewSource: string;
    depthFrom: string;
    momentsCount: (n: number) => string;
  };
  coach: {
    yourMove: string;
    retryPrompt: string;
    cancel: string;
    evaluating: string;
    engineUnavailable: string;
    variationChip: string;
    engineLine: string;
    betterWas: string;
    showPunishment: string;
    showIdea: string;
    showBest: string;
    findYourself: string;
    backToGame: string;
    deleteFromHere: string;
    guidedTitle: string;
    guidedPrev: string;
    guidedNext: string;
    guidedExit: string;
    playbackPunishment: string;
    playbackIdea: string;
    playbackBest: string;
    playbackStep: string;
    playbackExit: string;
    playbackToTree: string;
    playbackComputing: string;
    linesHiddenRetry: string;
    gameOverMate: string;
    gameOverDraw: string;
    analyzingGameFirst: string;
    thinking: string;
    depthShort: string;
  };
  moves: {
    title: string;
    copyPgn: string;
    copyFen: string;
    copyFullPgn: string;
    editPos: string;
    empty: string;
  };
  nav: {
    first: string;
    prev: string;
    next: string;
    last: string;
    lines: string;
    flip: string;
    sound: string;
  };
  games: {
    title: string;
    newGame: string;
    pgnOrFen: string;
    placeholder: string;
    analyzeBtn: string;
    openFile: string;
    emptyBoard: string;
    setupPos: string;
    fromScreenshot: string;
    pasteHint: string;
    myGames: string;
    storageLocal: string;
    storageMemory: string;
    emptyLibrary: string;
    openedBadge: string;
    sampleBadge: string;
    deleteConfirm: string;
    deleteLabel: string;
    multiGamePrompt: (n: number) => string;
    halfMoves: (n: number) => string;
    errEmpty: string;
    errNoMoves: string;
    errParse: string;
    errFile: string;
    errTooLarge: string;
    errBinaryFile: string;
    redirectedImageToast: string;
    errMoveRead: string;
    errHeaderFen: string;
    accShort: string;
  };
  settings: {
    title: string;
    language: string;
    langAuto: string;
    theme: string;
    themeSystem: string;
    themeLight: string;
    themeDark: string;
    boardTheme: string;
    boardBlue: string;
    boardGreen: string;
    boardWood: string;
    boardSlate: string;
    pieceStyle: string;
    pieceClassic: string;
    pieceNeo: string;
    soundToggle: string;
    arrowsToggle: string;
    engineTitle: string;
    engineFull: string;
    engineLite: string;
    engineNote: string;
    engineRunning: string;
    engineFullTag: string;
    engineSlowTag: string;
    engineFellBack: string;
    dropCache: string;
    depthTitle: string;
    presetFast: string;
    presetNormal: string;
    presetDeep: string;
    presetFastNote: string;
    presetNormalNote: string;
    presetDeepNote: string;
    depthHint: string;
    reanalyzeBtn: string;
    nickLabel: string;
    nickPlaceholder: string;
    nickHint: string;
    exportSection: string;
    copyAnnotatedPgn: string;
    mb: string;
    engineFailed: string;
    engineLoadingFull: string;
    engineBootingFull: string;
    engineLoading: string;
    engineFallbackLabel: string;
  };
  editor: {
    title: string;
    moveTool: string;
    eraserTool: string;
    whiteTurn: string;
    blackTurn: string;
    castling: string;
    white: string;
    black: string;
    startPos: string;
    clearBoard: string;
    flipBoard: string;
    fromGame: string;
    screenshotBtn: string;
    analyzeBtn: string;
    helpText: string;
    badFen: string;
    needWhiteKing: string;
    needBlackKing: string;
    twoWhiteKings: string;
    twoBlackKings: string;
    pawnBackRank: string;
    tooManyWhitePawns: string;
    tooManyBlackPawns: string;
    tooManyWhitePieces: string;
    tooManyBlackPieces: string;
    blackInCheckWhiteTurn: string;
    whiteInCheckBlackTurn: string;
    invalidPosition: string;
    shotOpening: string;
    shotOpenFail: string;
    shotRecognizing: string;
    shotModelFail: string;
    shotNotFound: string;
    shotRecognized: (n: number) => string;
    shotUnsure: (n: number) => string;
    shotCheckTurn: string;
    shotCheckFlip: string;
    shotBlackBottom: string;
    shotDrop: string;
  };
  toasts: {
    pgnCopied: string;
    fenCopied: string;
    copyFailed: string;
    alreadyInLibrary: string;
    openFailed: string;
    notFound: string;
    gameDeleted: string;
    deleteFailed: string;
    cacheDropped: string;
    saveQuota: string;
    saveFailed: string;
    engineFallback: string;
    addedToMoves: string;
  };
  lessons: {
    title: string;
    subtitle: string;
    tabOpenings: string;
    tabEndgames: string;
    filterAll: string;
    filterWhite: string;
    filterBlack: string;
    forWhite: string;
    forBlack: string;
    branchesCount: (n: number) => string;
    masteredCount: (done: number, total: number) => string;
    learnBtn: string;
    sparringBtn: string;
    demoBtn: string;
    practiceBtn: string;
    backToCatalog: string;
    modeLearn: string;
    modeDrill: string;
    modeSparring: string;
    modeDemo: string;
    modePractice: string;
    memoryRuleTitle: string;
    decisionTreeTitle: string;
    decisionTreeSub: string;
    hiddenBranch: string;
    sparringAlert: string;
    branchProgress: (cur: number, total: number) => string;
    moveProgress: (cur: number, total: number) => string;
    streakLabel: (n: number) => string;
    yourMovePlay: string;
    opponentThinking: string;
    trapTitle: string;
    correctMove: string;
    wrongMove: string;
    hintBtn: string;
    restartBtn: string;
    undoBtn: string;
    openAnalysisBtn: string;
    branchDoneTitle: string;
    sparringAllDoneTitle: string;
    drillNowBtn: string;
    sparringNowBtn: string;
    nextBranchBtn: string;
    repeatBtn: string;
    algorithmTitle: string;
    pitfallTitle: string;
    demoStepLabel: (cur: number, total: number) => string;
    demoStartPrompt: string;
    tryPracticeBtn: string;
    practicePosTitle: string;
    mateInLabel: (n: number) => string;
    movesMadeLabel: (n: number) => string;
    engineThinking: string;
    practiceWinTitle: string;
    practiceWinDesc: (moves: number, par: number) => string;
    practiceStalemateTitle: string;
    practiceStalemateDesc: string;
    practiceDrawTitle: string;
    practiceDrawDesc: string;
    practiceWarnLost: string;
    nextPositionBtn: string;
    nextLessonBtn: string;
  };
  footer: string;
}

export const RU: Translations = {
  appName: 'Анализатор партий',
  pageTitle: 'Анализатор партий — Stockfish 19',
  brandSub: 'Stockfish 19',
  tabs: {
    review: 'Обзор',
    analysis: 'Разбор',
  },
  header: {
    gamesBtn: 'Разбор партий',
    lessonsBtn: 'Уроки',
    settingsBtn: 'Настройки',
    freeAnalysis: 'Свободный анализ',
    positionAnalysis: 'Анализ позиции',
    sampleTag: 'Пример',
    whiteToMove: 'ход белых',
    blackToMove: 'ход чёрных',
    minSuffix: 'мин',
  },
  cls: {
    brilliant: { label: 'Блестящий ход', short: 'Блестящие' },
    great: { label: 'Отличный ход', short: 'Отличные' },
    best: { label: 'Лучший ход', short: 'Лучшие' },
    excellent: { label: 'Превосходный ход', short: 'Превосходные' },
    good: { label: 'Хороший ход', short: 'Хорошие' },
    book: { label: 'Теория', short: 'Теория' },
    inaccuracy: { label: 'Неточность', short: 'Неточности' },
    mistake: { label: 'Ошибка', short: 'Ошибки' },
    miss: { label: 'Упущение', short: 'Упущения' },
    blunder: { label: 'Зевок', short: 'Зевки' },
    forced: { label: 'Единственный ход', short: 'Единственные' },
  },
  review: {
    accuracy: 'Точность',
    gameRating: 'Рейтинг игры',
    phasesTitle: 'Качество по фазам',
    phaseOpening: 'Дебют',
    phaseMiddlegame: 'Миттельшпиль',
    phaseEndgame: 'Эндшпиль',
    startGuided: 'Начать обзор',
    resumeGuided: 'Продолжить обзор',
    noKeyMoments: 'Критических ошибок и переломов не найдено',
    keyMomentsTitle: 'Ключевые моменты',
    tallyTitle: 'Итоги по ходам',
    whiteBlack: 'белые · чёрные',
    evalGraphTitle: 'График оценки',
    analyzingProgress: 'Разобрано ходов',
    analyzingBy: 'разбирает партию прямо в браузере…',
    freeBoardIntro: 'Позиция для свободного анализа. Делайте ходы на доске — движок оценит каждый ход и покажет лучшие линии.',
    editPosition: 'Изменить позицию',
    anotherGame: 'Другая партия',
    reviewSource: 'Разбор',
    depthFrom: 'глубина от',
    momentsCount: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'момент' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'момента' : 'моментов'}`,
  },
  coach: {
    yourMove: 'Ваш ход',
    retryPrompt: 'Найдите ход сильнее, чем',
    cancel: 'Отмена',
    evaluating: 'Оцениваю ход…',
    engineUnavailable: 'Движок недоступен, оценить ход не получится.',
    variationChip: 'вариант',
    engineLine: 'Линия движка',
    betterWas: 'Лучше было',
    showPunishment: 'Показать наказание',
    showIdea: 'Показать идею',
    showBest: 'Лучший ход',
    findYourself: 'Найти самому',
    backToGame: 'К партии',
    deleteFromHere: 'Удалить ветку',
    guidedTitle: 'Обзор партии',
    guidedPrev: 'Назад',
    guidedNext: 'Следующий',
    guidedExit: 'Завершить',
    playbackPunishment: 'Наказание',
    playbackIdea: 'Идея хода',
    playbackBest: 'Лучшая линия',
    playbackStep: 'Шаг',
    playbackExit: 'Вернуться к ходу',
    playbackToTree: 'В ходы',
    playbackComputing: 'Считаю опровержение…',
    linesHiddenRetry: 'Линии скрыты, пока вы ищете ход',
    gameOverMate: 'Мат. Партия окончена',
    gameOverDraw: 'Ничья: ходов нет или недостаточно материала',
    analyzingGameFirst: 'Идёт разбор партии…',
    thinking: 'Считаю…',
    depthShort: 'гл.',
  },
  moves: {
    title: 'Ходы',
    copyPgn: 'Копировать PGN',
    copyFen: 'FEN',
    copyFullPgn: 'Полный PGN с разбором',
    editPos: 'Редактор позиции',
    empty: 'Ходов пока нет. Сделайте ход на доске или загрузите партию.',
  },
  nav: {
    first: 'В начало',
    prev: 'Назад',
    next: 'Вперёд',
    last: 'В конец',
    lines: 'Линии движка',
    flip: 'Перевернуть доску',
    sound: 'Звуки',
  },
  games: {
    title: 'Партии и импорт',
    newGame: 'Новая партия',
    pgnOrFen: 'PGN или FEN',
    placeholder: '[White "…"]\n1. e4 e5 2. Nf3 …',
    analyzeBtn: 'Разобрать партию',
    openFile: 'Файл .pgn',
    emptyBoard: 'Пустая доска',
    setupPos: 'Расставить',
    fromScreenshot: 'Со скриншота',
    pasteHint: 'Скопируйте PGN на chess.com или lichess и вставьте выше. Скриншот доски также можно вставить через Ctrl+V или перетащить прямо в окно.',
    myGames: 'Мои партии',
    storageLocal: 'Партии сохраняются локально в этом браузере.',
    storageMemory: 'Сохранение недоступно: партии пропадут после закрытия вкладки.',
    emptyLibrary: 'Здесь появятся ваши разобранные партии.',
    openedBadge: 'открыта',
    sampleBadge: 'пример',
    deleteConfirm: 'Удалить?',
    deleteLabel: 'Удалить партию',
    multiGamePrompt: (n) => `В тексте найдено ${n} партий. Выберите нужную:`,
    halfMoves: (n) => `${n} полуходов`,
    errEmpty: 'Вставьте PGN или FEN партии',
    errNoMoves: 'В тексте не нашлось ходов партии',
    errParse: 'Не удалось разобрать текст',
    errFile: 'Не удалось прочитать файл',
    errTooLarge: 'Файл слишком большой для PGN (максимум 2 МБ)',
    errBinaryFile: 'Это бинарный файл, а не текстовый PGN',
    redirectedImageToast: 'Выбрано изображение — открыл распознавание доски',
    errMoveRead: 'Не удалось разобрать ход',
    errHeaderFen: 'Некорректный FEN в заголовке, использована начальная позиция',
    accShort: 'точность',
  },
  settings: {
    title: 'Настройки',
    language: 'Язык интерфейса и тренера',
    langAuto: 'Авто',
    theme: 'Тема оформления',
    themeSystem: 'Системная',
    themeLight: 'Светлая',
    themeDark: 'Тёмная',
    boardTheme: 'Цвет доски',
    boardBlue: 'Синяя',
    boardGreen: 'Зелёная',
    boardWood: 'Дерево',
    boardSlate: 'Графит',
    pieceStyle: 'Стиль фигур',
    pieceClassic: 'Классика',
    pieceNeo: 'Контрастные',
    soundToggle: 'Звуки ходов и событий',
    arrowsToggle: 'Стрелка лучшего хода на доске',
    engineTitle: 'Движок Stockfish 19',
    engineFull: 'Полный',
    engineLite: 'Облегчённый',
    engineNote: 'Полный Stockfish 19 точнее оценивает позиции (~500 МБ ОЗУ). Скачивается один раз (99 МБ) и кэшируется в браузере.',
    engineRunning: 'Сейчас работает',
    engineFullTag: 'полный',
    engineSlowTag: 'медленный режим',
    engineFellBack: 'Полный движок не запустился на этом устройстве, работает облегчённый.',
    dropCache: 'Удалить кэш полного движка',
    depthTitle: 'Глубина разбора',
    presetFast: 'Быстро',
    presetNormal: 'Обычно',
    presetDeep: 'Глубоко',
    presetFastNote: 'Партия из 40 ходов разбирается примерно за 30–60 секунд (глубина 12).',
    presetNormalNote: 'Оптимальный баланс скорости и точности — около 1–2 минут (глубина 14).',
    presetDeepNote: 'Максимальная точность, но в 3–4 раза дольше (глубина 18).',
    depthHint: 'При повышении глубины или переходе на полный движок текущая партия переразберётся автоматически.',
    reanalyzeBtn: 'Переразобрать текущую партию',
    nickLabel: 'Ваш ник (автоповорот доски)',
    nickPlaceholder: 'Ник на chess.com / lichess',
    nickHint: 'Если вы играли чёрными, доска автоматически развернётся к вам.',
    exportSection: 'Экспорт',
    copyAnnotatedPgn: 'Скопировать полный PGN с разбором',
    mb: 'МБ',
    engineFailed: 'Движок не запустился',
    engineLoadingFull: 'Загружаю полный Stockfish 19',
    engineBootingFull: 'Запускаю полный Stockfish 19…',
    engineLoading: 'Загружаю Stockfish 19…',
    engineFallbackLabel: 'Stockfish 19 (запасной режим)',
  },
  editor: {
    title: 'Расстановка позиции',
    moveTool: 'Переставлять',
    eraserTool: 'Ластик',
    whiteTurn: 'Ход белых',
    blackTurn: 'Ход чёрных',
    castling: 'Рокировка',
    white: 'Белые',
    black: 'Чёрные',
    startPos: 'Начальная',
    clearBoard: 'Очистить',
    flipBoard: 'Перевернуть',
    fromGame: 'Из партии',
    screenshotBtn: 'Скриншот…',
    analyzeBtn: 'Анализировать позицию',
    helpText: 'Выберите фигуру и нажимайте на клетки; повторный клик убирает её. Скриншот можно выбрать кнопкой, вставить (Ctrl+V) или перетащить в окно.',
    badFen: 'Это не похоже на FEN',
    needWhiteKing: 'Поставьте белого короля',
    needBlackKing: 'Поставьте чёрного короля',
    twoWhiteKings: 'На доске два белых короля',
    twoBlackKings: 'На доске два чёрных короля',
    pawnBackRank: 'Пешка не может стоять на 1-й или 8-й горизонтали',
    tooManyWhitePawns: 'У белых больше 8 пешек',
    tooManyBlackPawns: 'У чёрных больше 8 пешек',
    tooManyWhitePieces: 'У белых больше 16 фигур',
    tooManyBlackPieces: 'У чёрных больше 16 фигур',
    blackInCheckWhiteTurn: 'Чёрный король под шахом, а ход белых: так не бывает',
    whiteInCheckBlackTurn: 'Белый король под шахом, а ход чёрных: так не бывает',
    invalidPosition: 'Такую позицию нельзя разобрать',
    shotOpening: 'Открываю изображение…',
    shotOpenFail: 'Не удалось открыть изображение',
    shotRecognizing: 'Распознаю фигуры…',
    shotModelFail: 'Не удалось загрузить модель распознавания. Расставьте фигуры вручную.',
    shotNotFound: 'Доску на картинке найти не удалось: подвиньте рамку и потяните за угол, чтобы клетки совпали. ',
    shotRecognized: (n) => `Распознано фигур: ${n}. Сверьте позицию с картинкой`,
    shotUnsure: (n) => `: сомнительные клетки обведены (${n})`,
    shotCheckTurn: '. Проверьте, чей ход.',
    shotCheckFlip: '. Проверьте ориентацию доски ниже и чей ход.',
    shotBlackBottom: 'На скриншоте снизу чёрные',
    shotDrop: 'Убрать скриншот',
  },
  toasts: {
    pgnCopied: 'PGN скопирован',
    fenCopied: 'FEN скопирован',
    copyFailed: 'Не удалось скопировать в буфер обмена',
    alreadyInLibrary: 'Эта партия уже в списке, открываю её',
    openFailed: 'Не удалось открыть партию',
    notFound: 'Партия не найдена',
    gameDeleted: 'Партия удалена',
    deleteFailed: 'Не удалось удалить партию',
    cacheDropped: 'Кэш полного движка удалён',
    saveQuota: 'Хранилище браузера заполнено: удалите старые партии',
    saveFailed: 'Не удалось сохранить партию',
    engineFallback: 'Полный движок не запустился на этом устройстве, работает облегчённый',
    addedToMoves: 'Линия добавлена в варианты',
  },
  lessons: {
    title: 'Интерактивные уроки',
    subtitle: 'Учи дебюты по карте развилок с живым спаррингом и тренируй маты против Stockfish 19.',
    tabOpenings: 'Дебюты',
    tabEndgames: 'Эндшпили и маты',
    filterAll: 'Все',
    filterWhite: 'За белых',
    filterBlack: 'За чёрных',
    forWhite: 'Белыми',
    forBlack: 'Чёрными',
    branchesCount: (n) => `${n} ${n === 1 ? 'ветка' : n < 5 ? 'ветки' : 'веток'}`,
    masteredCount: (done, total) => `${done} / ${total}`,
    learnBtn: 'Изучать',
    sparringBtn: 'Спарринг',
    demoBtn: 'Схема',
    practiceBtn: 'Практика',
    backToCatalog: 'К урокам',
    modeLearn: 'Объяснение',
    modeDrill: 'Тренировка',
    modeSparring: 'Спарринг',
    modeDemo: 'Схема и демо',
    modePractice: 'Практика',
    memoryRuleTitle: 'Якорь памяти',
    decisionTreeTitle: 'Карта веток: если соперник пошёл…',
    decisionTreeSub: 'Выбери любую ветку или запусти «Спарринг», чтобы соперник сам выбирал развилки.',
    hiddenBranch: 'Скрыто до развилки в спарринге',
    sparringAlert: 'Развилка',
    branchProgress: (cur, total) => `Ветка ${cur} из ${total}`,
    moveProgress: (cur, total) => `Ход ${cur} / ${total}`,
    streakLabel: (n) => `Серия: ${n}`,
    yourMovePlay: 'Твой ход',
    opponentThinking: 'Соперник отвечает…',
    trapTitle: 'Осторожно, ловушка',
    correctMove: 'Отлично!',
    wrongMove: 'Попробуй другой ход',
    hintBtn: 'Подсказка',
    restartBtn: 'Заново',
    undoBtn: 'Отменить ход',
    openAnalysisBtn: 'В анализ',
    branchDoneTitle: 'Ветка пройдена!',
    sparringAllDoneTitle: 'Все ветки дебюта пройдены!',
    drillNowBtn: 'Закрепить без подсказок',
    sparringNowBtn: 'Спарринг по всем веткам',
    nextBranchBtn: 'Следующая ветка',
    repeatBtn: 'Повторить',
    algorithmTitle: 'Алгоритм постановки мата',
    pitfallTitle: 'Частая ошибка',
    demoStepLabel: (cur, total) => `Шаг ${cur} / ${total}`,
    demoStartPrompt: 'Нажми «Вперёд» или ▶, чтобы посмотреть пошаговый разбор алгоритма со стрелками.',
    tryPracticeBtn: 'Попробовать против Stockfish',
    practicePosTitle: 'Тренировочная позиция',
    mateInLabel: (n) => `Мат в ${n}`,
    movesMadeLabel: (n) => `Ходов: ${n}`,
    engineThinking: 'Stockfish защищается…',
    practiceWinTitle: 'Мат поставлен!',
    practiceWinDesc: (moves, par) => `Выполнено за ${moves} ходов (ориентир на 3★ — до ${par}).`,
    practiceStalemateTitle: 'Пат — ничья!',
    practiceStalemateDesc: 'У короля соперника не осталось ходов, но шаха нет. Откати последний ход и оставь ему хотя бы 1 клетку!',
    practiceDrawTitle: 'Ничья',
    practiceDrawDesc: 'Позиция завершилась вничью (недостаточно материала или повторение). Попробуй откатить ход или начать заново.',
    practiceWarnLost: 'Осторожно: перевес упущен или потеряна фигура — нажми «Отменить ход», чтобы попробовать иначе.',
    nextPositionBtn: 'Следующая позиция',
    nextLessonBtn: 'Следующий урок',
  },
  footer: 'Анализ работает локально в браузере: Stockfish 19 (GPLv3), chess.js, дебюты Lichess (CC0), распознавание скриншотов на базе встроенной CNN.',
};

export const EN: Translations = {
  appName: 'Chess Review',
  pageTitle: 'Chess Review — Stockfish 19',
  brandSub: 'Stockfish 19',
  tabs: {
    review: 'Review',
    analysis: 'Analysis',
  },
  header: {
    gamesBtn: 'Game Review',
    lessonsBtn: 'Lessons',
    settingsBtn: 'Settings',
    freeAnalysis: 'Free Analysis',
    positionAnalysis: 'Position Analysis',
    sampleTag: 'Sample',
    whiteToMove: 'White to move',
    blackToMove: 'Black to move',
    minSuffix: 'min',
  },
  cls: {
    brilliant: { label: 'Brilliant', short: 'Brilliant' },
    great: { label: 'Great Move', short: 'Great' },
    best: { label: 'Best Move', short: 'Best' },
    excellent: { label: 'Excellent', short: 'Excellent' },
    good: { label: 'Good', short: 'Good' },
    book: { label: 'Book', short: 'Book' },
    inaccuracy: { label: 'Inaccuracy', short: 'Inaccuracies' },
    mistake: { label: 'Mistake', short: 'Mistakes' },
    miss: { label: 'Miss', short: 'Misses' },
    blunder: { label: 'Blunder', short: 'Blunders' },
    forced: { label: 'Forced', short: 'Forced' },
  },
  review: {
    accuracy: 'Accuracy',
    gameRating: 'Game Rating',
    phasesTitle: 'Game Phases',
    phaseOpening: 'Opening',
    phaseMiddlegame: 'Middlegame',
    phaseEndgame: 'Endgame',
    startGuided: 'Start Review',
    resumeGuided: 'Continue Review',
    noKeyMoments: 'No major turning points detected',
    keyMomentsTitle: 'Key Moments',
    tallyTitle: 'Move Breakdown',
    whiteBlack: 'white · black',
    evalGraphTitle: 'Evaluation Graph',
    analyzingProgress: 'Analyzed moves',
    analyzingBy: 'is reviewing the game locally in your browser…',
    freeBoardIntro: 'Free analysis board. Play moves on the board to get instant Stockfish evaluation and commentary.',
    editPosition: 'Edit Position',
    anotherGame: 'Load Game',
    reviewSource: 'Review',
    depthFrom: 'min depth',
    momentsCount: (n) => `${n} ${n === 1 ? 'moment' : 'moments'}`,
  },
  coach: {
    yourMove: 'Your Move',
    retryPrompt: 'Find a stronger move than',
    cancel: 'Cancel',
    evaluating: 'Evaluating move…',
    engineUnavailable: 'Engine unavailable, cannot evaluate this move.',
    variationChip: 'variation',
    engineLine: 'Engine Line',
    betterWas: 'Best was',
    showPunishment: 'Show Punishment',
    showIdea: 'Show Idea',
    showBest: 'Show Best',
    findYourself: 'Retry',
    backToGame: 'Back to Game',
    deleteFromHere: 'Delete Branch',
    guidedTitle: 'Game Review',
    guidedPrev: 'Prev',
    guidedNext: 'Next',
    guidedExit: 'Done',
    playbackPunishment: 'Punishment',
    playbackIdea: 'Move Idea',
    playbackBest: 'Best Line',
    playbackStep: 'Step',
    playbackExit: 'Back to Move',
    playbackToTree: 'Add Line',
    playbackComputing: 'Calculating refutation…',
    linesHiddenRetry: 'Engine lines hidden while you look for the move',
    gameOverMate: 'Checkmate. Game over',
    gameOverDraw: 'Draw: no legal moves or insufficient material',
    analyzingGameFirst: 'Reviewing game…',
    thinking: 'Calculating…',
    depthShort: 'd',
  },
  moves: {
    title: 'Moves',
    copyPgn: 'Copy PGN',
    copyFen: 'FEN',
    copyFullPgn: 'Full Annotated PGN',
    editPos: 'Board Editor',
    empty: 'No moves yet. Make a move on the board or import a game.',
  },
  nav: {
    first: 'Start',
    prev: 'Previous',
    next: 'Next',
    last: 'End',
    lines: 'Engine Lines',
    flip: 'Flip Board',
    sound: 'Sound',
  },
  games: {
    title: 'Games & Import',
    newGame: 'Import Game',
    pgnOrFen: 'PGN or FEN',
    placeholder: '[White "…"]\n1. e4 e5 2. Nf3 …',
    analyzeBtn: 'Review Game',
    openFile: 'Open .pgn',
    emptyBoard: 'Empty Board',
    setupPos: 'Setup Board',
    fromScreenshot: 'From Screenshot',
    pasteHint: 'Copy a PGN from chess.com or lichess and paste it above. You can also paste (Ctrl+V) or drag-and-drop a board screenshot anywhere.',
    myGames: 'My Games',
    storageLocal: 'Games are saved locally in this browser.',
    storageMemory: 'Storage unavailable: games will be lost when closing this tab.',
    emptyLibrary: 'Your reviewed games will appear here.',
    openedBadge: 'open',
    sampleBadge: 'sample',
    deleteConfirm: 'Delete?',
    deleteLabel: 'Delete game',
    multiGamePrompt: (n) => `Found ${n} games in the text. Pick one:`,
    halfMoves: (n) => `${n} plies`,
    errEmpty: 'Paste a PGN or FEN to review',
    errNoMoves: 'No chess moves found in the input',
    errParse: 'Could not parse the input',
    errFile: 'Failed to read file',
    errTooLarge: 'File is too large for a PGN (max 2 MB)',
    errBinaryFile: 'This is a binary file, not a plain-text PGN',
    redirectedImageToast: 'Image selected — opened board recognizer',
    errMoveRead: 'Could not parse move',
    errHeaderFen: 'Invalid FEN header; using the starting position',
    accShort: 'accuracy',
  },
  settings: {
    title: 'Settings',
    language: 'Language (UI & Coach)',
    langAuto: 'Auto',
    theme: 'Appearance',
    themeSystem: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    boardTheme: 'Board Theme',
    boardBlue: 'Blue',
    boardGreen: 'Green',
    boardWood: 'Wood',
    boardSlate: 'Slate',
    pieceStyle: 'Piece Style',
    pieceClassic: 'Classic',
    pieceNeo: 'Bold',
    soundToggle: 'Move & event sounds',
    arrowsToggle: 'Show best-move arrow on board',
    engineTitle: 'Stockfish 19 Engine',
    engineFull: 'Full',
    engineLite: 'Lite',
    engineNote: 'Full Stockfish 19 is stronger (~500 MB RAM). Downloaded once (99 MB) and cached in your browser.',
    engineRunning: 'Currently running',
    engineFullTag: 'full',
    engineSlowTag: 'fallback mode',
    engineFellBack: 'Full engine could not start on this device; running Lite instead.',
    dropCache: 'Clear cached full engine',
    depthTitle: 'Review Depth',
    presetFast: 'Fast',
    presetNormal: 'Standard',
    presetDeep: 'Deep',
    presetFastNote: '40-move game takes ~30–60s (depth 12).',
    presetNormalNote: 'Balanced speed and accuracy — ~1–2 min (depth 14).',
    presetDeepNote: 'Highest accuracy, ~3–4× slower (depth 18).',
    depthHint: 'Switching to deeper review or Full engine automatically re-reviews the current game.',
    reanalyzeBtn: 'Re-analyze current game',
    nickLabel: 'Your Username (auto-flip)',
    nickPlaceholder: 'chess.com / lichess username',
    nickHint: 'Automatically flips the board when you played Black.',
    exportSection: 'Export',
    copyAnnotatedPgn: 'Copy Full Annotated PGN',
    mb: 'MB',
    engineFailed: 'Engine failed to start',
    engineLoadingFull: 'Downloading Full Stockfish 19',
    engineBootingFull: 'Starting Full Stockfish 19…',
    engineLoading: 'Loading Stockfish 19…',
    engineFallbackLabel: 'Stockfish 19 (fallback)',
  },
  editor: {
    title: 'Position Editor',
    moveTool: 'Move',
    eraserTool: 'Eraser',
    whiteTurn: 'White to move',
    blackTurn: 'Black to move',
    castling: 'Castling',
    white: 'White',
    black: 'Black',
    startPos: 'Starting',
    clearBoard: 'Clear',
    flipBoard: 'Flip',
    fromGame: 'From Game',
    screenshotBtn: 'Screenshot…',
    analyzeBtn: 'Analyze Position',
    helpText: 'Pick a piece and click squares to place it; click again to remove. Paste a screenshot (Ctrl+V) or drop an image file anytime.',
    badFen: 'Does not look like a valid FEN',
    needWhiteKing: 'Place a White king',
    needBlackKing: 'Place a Black king',
    twoWhiteKings: 'There are two White kings on the board',
    twoBlackKings: 'There are two Black kings on the board',
    pawnBackRank: 'Pawns cannot stand on the 1st or 8th rank',
    tooManyWhitePawns: 'White has more than 8 pawns',
    tooManyBlackPawns: 'Black has more than 8 pawns',
    tooManyWhitePieces: 'White has more than 16 pieces',
    tooManyBlackPieces: 'Black has more than 16 pieces',
    blackInCheckWhiteTurn: 'Black king is in check while it is White to move',
    whiteInCheckBlackTurn: 'White king is in check while it is Black to move',
    invalidPosition: 'This position cannot be analyzed',
    shotOpening: 'Opening image…',
    shotOpenFail: 'Could not open image',
    shotRecognizing: 'Recognizing pieces…',
    shotModelFail: 'Could not load the recognition model. Place pieces manually.',
    shotNotFound: 'Board grid was not detected automatically: move and resize the frame to match the squares. ',
    shotRecognized: (n) => `Detected ${n} pieces. Double-check the board`,
    shotUnsure: (n) => `: uncertain squares are highlighted (${n})`,
    shotCheckTurn: '. Check whose turn it is.',
    shotCheckFlip: '. Check board orientation below and whose turn it is.',
    shotBlackBottom: 'Black is at the bottom in screenshot',
    shotDrop: 'Remove screenshot',
  },
  toasts: {
    pgnCopied: 'PGN copied',
    fenCopied: 'FEN copied',
    copyFailed: 'Clipboard access denied',
    alreadyInLibrary: 'Game already in your library, opening it',
    openFailed: 'Could not open game',
    notFound: 'Game not found',
    gameDeleted: 'Game deleted',
    deleteFailed: 'Could not delete game',
    cacheDropped: 'Cached full engine removed',
    saveQuota: 'Browser storage full: delete some older games',
    saveFailed: 'Failed to save game',
    engineFallback: 'Full engine failed on this device; running Lite instead',
    addedToMoves: 'Line added to moves',
  },
  lessons: {
    title: 'Interactive Lessons',
    subtitle: 'Master opening branch trees with live sparring and practice checkmates against Stockfish 19.',
    tabOpenings: 'Openings',
    tabEndgames: 'Endgames & Mates',
    filterAll: 'All',
    filterWhite: 'As White',
    filterBlack: 'As Black',
    forWhite: 'White',
    forBlack: 'Black',
    branchesCount: (n) => `${n} ${n === 1 ? 'branch' : 'branches'}`,
    masteredCount: (done, total) => `${done} / ${total}`,
    learnBtn: 'Learn',
    sparringBtn: 'Sparring',
    demoBtn: 'Guide',
    practiceBtn: 'Practice',
    backToCatalog: 'All Lessons',
    modeLearn: 'Learn',
    modeDrill: 'Drill',
    modeSparring: 'Sparring',
    modeDemo: 'Guide & Demo',
    modePractice: 'Practice',
    memoryRuleTitle: 'Memory Anchor',
    decisionTreeTitle: 'Branch Map: If opponent plays…',
    decisionTreeSub: 'Pick any branch to study, or run Sparring so the opponent mixes branches unpredictably.',
    hiddenBranch: 'Hidden until the fork in Sparring',
    sparringAlert: 'Branch',
    branchProgress: (cur, total) => `Branch ${cur} of ${total}`,
    moveProgress: (cur, total) => `Move ${cur} / ${total}`,
    streakLabel: (n) => `Streak: ${n}`,
    yourMovePlay: 'Your move',
    opponentThinking: 'Opponent replying…',
    trapTitle: 'Watch out — Trap',
    correctMove: 'Spot on!',
    wrongMove: 'Try another move',
    hintBtn: 'Hint',
    restartBtn: 'Restart',
    undoBtn: 'Undo',
    openAnalysisBtn: 'Analyze',
    branchDoneTitle: 'Branch completed!',
    sparringAllDoneTitle: 'All opening branches cleared!',
    drillNowBtn: 'Drill without hints',
    sparringNowBtn: 'Spar all branches',
    nextBranchBtn: 'Next branch',
    repeatBtn: 'Repeat',
    algorithmTitle: 'Checkmate Algorithm',
    pitfallTitle: 'Common Pitfall',
    demoStepLabel: (cur, total) => `Step ${cur} / ${total}`,
    demoStartPrompt: 'Press Next or ▶ to walk through the step-by-step technique with arrows.',
    tryPracticeBtn: 'Practice vs Stockfish',
    practicePosTitle: 'Practice Position',
    mateInLabel: (n) => `Mate in ${n}`,
    movesMadeLabel: (n) => `Moves: ${n}`,
    engineThinking: 'Stockfish defending…',
    practiceWinTitle: 'Checkmate!',
    practiceWinDesc: (moves, par) => `Finished in ${moves} moves (3★ target: ≤ ${par}).`,
    practiceStalemateTitle: 'Stalemate — Draw!',
    practiceStalemateDesc: 'The opponent’s king has no legal moves and is not in check. Undo your last move and leave them at least 1 square!',
    practiceDrawTitle: 'Draw',
    practiceDrawDesc: 'The game ended in a draw (insufficient material or repetition). Undo or restart to try again.',
    practiceWarnLost: 'Careful: the forced win slipped or material was lost — hit Undo to try another move.',
    nextPositionBtn: 'Next position',
    nextLessonBtn: 'Next lesson',
  },
  footer: 'Runs 100% locally in your browser: Stockfish 19 (GPLv3), chess.js, Lichess openings (CC0), and built-in CNN screenshot recognition.',
};

export function detectBrowserLang(): 'ru' | 'en' {
  if (typeof navigator === 'undefined') return 'en';
  const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
  for (const raw of list) {
    const lc = (raw || '').toLowerCase();
    if (lc.startsWith('ru')) return 'ru';
    if (lc.startsWith('en')) return 'en';
  }
  return 'en';
}

export function getTranslations(lang: 'ru' | 'en'): Translations {
  return lang === 'ru' ? RU : EN;
}
