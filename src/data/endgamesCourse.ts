import type { Color } from '../core/types';
import type { BiText, ConceptArrow } from './openingsCourse';

export interface EndgameDemoStep {
  san: string;
  explain: BiText;
  arrows?: ConceptArrow[];
  targets?: string[];
}

export interface EndgamePracticePos {
  id: string;
  label: BiText;
  fen: string;
  /** Target move count for 3-star mastery */
  parMoves: number;
  /** Optional static target squares highlighted in practice (e.g. bishop's corners a8/h1) */
  targets?: string[];
}

export interface EndgameLesson {
  id: string;
  difficulty: 1 | 2 | 3;
  color: Color;
  /** Piece icons displayed as a visual badge on the catalog card, e.g. ['wR', 'wR'] */
  pieceIcons: string[];
  name: BiText;
  subtitle: BiText;
  /** Short memorable algorithm rule */
  memoryRule: BiText;
  /** Step-by-step mental checklist (3-4 short steps) */
  stepsChecklist: BiText[];
  /** Key pitfall to avoid (e.g. stalemate, wrong corner) */
  pitfall: BiText;
  /** 'mate' = goal is checkmate; 'promote_or_mate' = checkmate (or safe promotion then mate) */
  goalType: 'mate' | 'promote_or_mate';
  previewFen: string;
  demoStartFen: string;
  demoSteps: EndgameDemoStep[];
  practice: EndgamePracticePos[];
}

export const ENDGAMES_COURSE: EndgameLesson[] = [
  // =========================================================================
  // 1. TWO ROOKS MATE (LAWNMOWER / LADDER)
  // =========================================================================
  {
    id: 'two-rooks',
    difficulty: 1,
    color: 'w',
    pieceIcons: ['wR', 'wR'],
    name: { ru: 'Мат двумя ладьями', en: 'Two Rooks Checkmate' },
    subtitle: { ru: 'Метод «лесенки» — самый простой и быстрый линейный мат.', en: 'The Ladder (Lawnmower) method — the fastest basic mate.' },
    memoryRule: {
      ru: 'Одна ладья отрезает линию, вторая даёт шах на следующей. Если король подошёл к ладье — просто перебрось её на другой край доски!',
      en: 'One rook cuts off a rank, the other gives check on the next. If the king attacks a rook, swing it to the opposite edge!',
    },
    stepsChecklist: [
      { ru: 'Поставь две ладьи на соседние линии (не на одну — чтобы не мешали друг другу).', en: 'Place rooks on adjacent files/ranks so they never block each other.' },
      { ru: 'По очереди давай шахи, сдвигая чужого короля ряд за рядом к краю доски.', en: 'Alternate checks, rolling the enemy king rank by rank toward the edge.' },
      { ru: 'Если король подошёл вплотную к ладье — уведи её на противоположный фланг и продолжи «лесенку».', en: 'When the enemy king approaches a rook, swing it to the far side and resume rolling.' },
    ],
    pitfall: {
      ru: 'Не оставляй ладью без защиты рядом с чужим королём и не ставь обе ладьи на одну линию.',
      en: 'Don’t leave a rook undefended next to the king, and don’t align both rooks on the same line.',
    },
    goalType: 'mate',
    previewFen: '6R1/7R/8/8/8/8/8/4k1K1 b - - 0 1',
    demoStartFen: '8/8/8/4k3/8/8/R7/1R4K1 w - - 0 1',
    demoSteps: [
      {
        san: 'Ra4',
        explain: { ru: 'Первая ладья отрезает 4-ю горизонталь — король чёрных больше не может спуститься вниз.', en: 'First rook cuts off the 4th rank — the Black king can no longer move down.' },
        arrows: [{ from: 'a4', to: 'h4', kind: 'idea' }],
      },
      { san: 'Kd5', explain: { ru: 'Король пытается держаться в центре.', en: 'The king tries to stay central.' } },
      {
        san: 'Rb5+',
        explain: { ru: 'Вторая ладья шагает на 5-ю с шахом! Поскольку 4-я отрезана, король обязан отступить вверх.', en: 'Second rook checks on the 5th! With the 4th rank cut off, the king must step backward.' },
        arrows: [{ from: 'b5', to: 'e5', kind: 'idea' }],
      },
      { san: 'Kc6', explain: { ru: 'Король подошёл к нашей ладье b5 и атакует её!', en: 'The king steps up and attacks your b5 rook!' } },
      {
        san: 'Rh5',
        explain: { ru: 'Главный приём «лесенки»! Спокойно перебрасываем атакованную ладью на другой край той же 5-й горизонтали — король всё ещё отрезан!', en: 'Key ladder trick! Swing the attacked rook to the far edge of the 5th rank — the king stays trapped!' },
        arrows: [{ from: 'b5', to: 'h5', kind: 'idea' }],
      },
      { san: 'Kb6', explain: { ru: 'Король бежит за второй ладьёй.', en: 'The king chases the other rook.' } },
      {
        san: 'Rg4',
        explain: { ru: 'Переводим вторую ладью на соседнюю вертикаль g, чтобы она снова могла шагать «лесенкой» рядом с h5.', en: 'Swing the second rook to the g-file so both rooks can roll together again.' },
      },
      { san: 'Kc6', explain: { ru: 'Чёрные ничего не могут сделать.', en: 'Black is helpless.' } },
      {
        san: 'Rg6+',
        explain: { ru: 'Шах по 6-й горизонтали! Оттесняем короля на 7-ю.', en: 'Check on the 6th rank! Pushing the king back to the 7th.' },
      },
      { san: 'Kd7', explain: { ru: 'Король отступает.', en: 'King retreats.' } },
      {
        san: 'Rh7+',
        explain: { ru: 'Шах по 7-й! Король прижат к самому краю доски.', en: 'Check on the 7th! The king is forced onto the edge.' },
      },
      { san: 'Ke8', explain: { ru: 'Последний ряд — выхода нет.', en: 'Back rank — nowhere left to run.' } },
      {
        san: 'Rg8#',
        explain: { ru: 'МАТ! Ладья h7 отрезает 7-ю линию, ладья g8 ставит мат по 8-й — даже свой король не понадобился!', en: 'CHECKMATE! Rh7 seals the 7th rank while Rg8 delivers mate on the 8th!' },
        targets: ['g8', 'h7'],
      },
    ],
    practice: [
      { id: '2r-1', label: { ru: 'Король в центре', en: 'King in the center' }, fen: '8/8/8/4k3/8/8/R7/1R4K1 w - - 0 1', parMoves: 9 },
      { id: '2r-2', label: { ru: 'Ладьи разбросаны', en: 'Scattered rooks' }, fen: '7R/8/8/3k4/8/8/8/R5K1 w - - 0 1', parMoves: 10 },
    ],
  },

  // =========================================================================
  // 2. KING + QUEEN VS KING
  // =========================================================================
  {
    id: 'king-queen',
    difficulty: 1,
    color: 'w',
    pieceIcons: ['wK', 'wQ'],
    name: { ru: 'Мат ферзём и королём', en: 'Queen & King Checkmate' },
    subtitle: { ru: 'Безотказный приём «хода конём» и защита от случайного пата.', en: 'The foolproof Knight’s-Distance method without stalemate.' },
    memoryRule: {
      ru: 'Держи ферзя на расстоянии ХОДА КОНЯ от чужого короля! Когда он на краю — ОСТАНОВИ ферзя (не ставь пат!), подведи своего короля и ставь мат вплотную.',
      en: 'Keep the queen a KNIGHT’S MOVE away from the enemy king! Once on the edge, FREEZE the queen (avoid stalemate!), march your king in, and deliver mate.',
    },
    stepsChecklist: [
      { ru: 'Поставь ферзя на расстояние «хода конём» от чужого короля — повторяй его шаги, сжимая до края доски.', en: 'Place the queen a knight’s jump from the enemy king and mirror their moves to the edge.' },
      { ru: 'Как только король попал на 8-ю/1-ю линию или край — ОСТАНОВИ ферзя на предпоследней линии, оставив королю 2 клетки (чтобы не было пата!).', en: 'Once on the edge, STOP moving the queen, leaving the king at least 2 squares so you never stalemate!' },
      { ru: 'Спокойно подведи своего короля напротив чужого и поставь мат ферзём вплотную под защитой короля.', en: 'Walk your own king up to support the queen, then deliver checkmate right next to the enemy king.' },
    ],
    pitfall: {
      ru: 'Самая частая ошибка — подогнать ферзя слишком близко к королю в углу (например, Qb6 против Ka8) и получить обидный ПАТ!',
      en: 'Most common mistake: putting the queen on c7/b6 when the king is on a8 — instant STALEMATE!',
    },
    goalType: 'mate',
    previewFen: '2k5/2Q5/1K6/8/8/8/8/8 b - - 0 1',
    demoStartFen: '8/3k4/8/4Q3/8/4K3/8/8 w - - 0 1',
    demoSteps: [
      {
        san: 'Qf6',
        explain: { ru: 'Встаём на расстояние «хода конём» от d7! Заметил? Ферзь одним ходом отрезал всю 6-ю горизонталь.', en: 'Knight’s move away from d7! The queen cuts off the entire 6th rank.' },
        arrows: [{ from: 'f6', to: 'd7', kind: 'idea' }],
      },
      { san: 'Kc7', explain: { ru: 'Король уходит влево.', en: 'King steps left.' } },
      {
        san: 'Qe6',
        explain: { ru: 'Просто повторяем шаг короля — снова «ход конём» от c7!', en: 'Simply mirror the king’s step — a knight’s jump from c7 again!' },
      },
      { san: 'Kb7', explain: { ru: 'Король отходит дальше.', en: 'King moves further.' } },
      {
        san: 'Qd6',
        explain: { ru: 'И ещё шаг вбок — сжимаем короля на край доски!', en: 'Mirror again — squeezing the king onto the edge!' },
      },
      { san: 'Kc8', explain: { ru: 'Король прижат к 8-й горизонтали!', en: 'King is forced onto the 8th rank!' } },
      {
        san: 'Qe7',
        explain: { ru: 'СТОП! Зафиксировали короля на 8-й линии (у него есть клетки b8 и c8 — пата не будет!). Больше ферзя не трогаем — зовём нашего короля!', en: 'FREEZE! The king is trapped on the 8th rank with b8/c8 open (zero stalemate risk!). Now bring in your king!' },
        targets: ['b8', 'c8'],
      },
      { san: 'Kb8', explain: { ru: 'Король ходит туда-сюда по последнему ряду.', en: 'The king shuffles along the back rank.' } },
      { san: 'Kd4', explain: { ru: 'Спокойно ведём своего короля на помощь.', en: 'March your king toward the action.' } },
      { san: 'Kc8', explain: { ru: 'Чёрные ждут своей участи.', en: 'Black waits helplessly.' } },
      { san: 'Kc5', explain: { ru: 'Ещё шаг вперёд.', en: 'One step closer.' } },
      { san: 'Kb8', explain: { ru: 'Король уходит на b8.', en: 'King steps to b8.' } },
      {
        san: 'Kb6',
        explain: { ru: 'Наш король встал на 6-ю горизонталь и надёжно прикрывает клетки b7 и c7!', en: 'Your king reaches the 6th rank, protecting c7 and b7!' },
        targets: ['c7'],
      },
      { san: 'Kc8', explain: { ru: 'Единственный ход чёрных.', en: 'Black’s only move.' } },
      {
        san: 'Qc7#',
        explain: { ru: 'МАТ вплотную под защитой своего короля! Никакого риска пата!', en: 'CHECKMATE right in front of the king, protected by Kb6!' },
        targets: ['c7', 'b6'],
      },
    ],
    practice: [
      { id: 'kq-1', label: { ru: 'Король уже близок к краю', en: 'King near the edge' }, fen: '8/3k4/8/4Q3/8/4K3/8/8 w - - 0 1', parMoves: 10 },
      { id: 'kq-2', label: { ru: 'Король в самом центре', en: 'King in the center' }, fen: '8/8/8/4k3/8/8/8/3Q2K1 w - - 0 1', parMoves: 13 },
    ],
  },

  // =========================================================================
  // 3. KING + ROOK VS KING
  // =========================================================================
  {
    id: 'king-rook',
    difficulty: 2,
    color: 'w',
    pieceIcons: ['wK', 'wR'],
    name: { ru: 'Мат одной ладьёй', en: 'Rook & King Checkmate' },
    subtitle: { ru: 'Обязательная техника: «коробка», оппозиция и выжидательный ход.', en: 'Essential technique: the box, opposition, and the waiting move.' },
    memoryRule: {
      ru: 'Отрежь короля в коробку ладьёй → встань королём напротив (оппозиция) → дай шах ладьёй! Если короли НЕ напротив — сделай выжидательный ход ладьёй на 1 клетку.',
      en: 'Cut off the king in a box → face them king-to-king (opposition) → check with the rook! Not facing? Make a 1-square waiting move with the rook!',
    },
    stepsChecklist: [
      { ru: 'Отрежь чужого короля ладьёй по горизонтали или вертикали («коробка»).', en: 'Cut the enemy king off in a smaller box using your rook.' },
      { ru: 'Подводи своего короля так, чтобы встать прямо напротив чужого (оппозиция) — тогда шах ладьёй сдвинет его к краю!', en: 'Bring your king directly opposite theirs (opposition) — then a rook check pushes them back!' },
      { ru: 'Если чужой король уклоняется и не встаёт напротив — сделай «выжидательный ход» ладьёй на 1 клетку вдоль линии, передавая ему ход (цугцванг).', en: 'If they dodge opposition, shift your rook 1 square along its line (waiting move) to force them into zugzwang.' },
    ],
    pitfall: {
      ru: 'Бесполезно давать шахи ладьёй, пока короли не стоят друг напротив друга — чужой король просто будет убегать обратно в центр!',
      en: 'Checking when kings are not opposite each other lets the enemy king slip right back toward the center!',
    },
    goalType: 'mate',
    previewFen: '1k4R1/8/1K6/8/8/8/8/8 b - - 0 1',
    demoStartFen: '3k4/8/4K3/8/8/8/8/R7 w - - 0 1',
    demoSteps: [
      {
        san: 'Ra7',
        explain: { ru: 'Отрезаем 7-ю горизонталь — чёрный король навсегда заперт на последнем ряду!', en: 'Cut off the 7th rank — the Black king is trapped on the back rank forever!' },
        arrows: [{ from: 'a7', to: 'h7', kind: 'idea' }],
      },
      { san: 'Kc8', explain: { ru: 'Король отходит, избегая оппозиции.', en: 'King sidesteps to avoid opposition.' } },
      {
        san: 'Kd6',
        explain: { ru: 'Идём следом за королём, не пуская его обратно вправо.', en: 'Follow the king, keeping it squeezed toward the corner.' },
      },
      { san: 'Kb8', explain: { ru: 'Чёрный король нападает на ладью a7!', en: 'Black’s king attacks your a7 rook!' } },
      {
        san: 'Rh7',
        explain: { ru: 'Спокойно перебрасываем ладью на другой фланг по той же 7-й линии — коробка сохранена!', en: 'Swing the rook to the far end of the 7th rank — keeping the king trapped!' },
        arrows: [{ from: 'a7', to: 'h7', kind: 'idea' }],
      },
      { san: 'Kc8', explain: { ru: 'Король вернулся на c8, но короли стоят по диагонали (c8 и d6), НЕ напротив!', en: 'King returns to c8 — kings are diagonal, NOT opposite yet!' } },
      {
        san: 'Rg7',
        explain: { ru: 'МАГИЯ ВЫЖИДАТЕЛЬНОГО ХОДА! Просто сдвигаем ладью на 1 клетку — передаём очередь хода чёрным. Если бы они пошли Kd8, сразу был бы мат Rg8#!', en: 'THE WAITING MOVE! Shift the rook 1 square to pass the turn — if 4…Kd8 then 5.Rg8# immediately!' },
        targets: ['g7'],
      },
      { san: 'Kb8', explain: { ru: 'Чёрные бегут в угол a8, чтобы не встать в оппозицию на d8.', en: 'Black runs toward the corner to delay mate.' } },
      { san: 'Kc6', explain: { ru: 'Сжимаем ещё теснее!', en: 'Squeeze tighter!' } },
      { san: 'Ka8', explain: { ru: 'Король загнан в угол — но у него нет выбора.', en: 'Cornered with nowhere left to go.' } },
      {
        san: 'Kb6',
        explain: { ru: 'Идём на b6 — теперь у чёрного короля ровно ОДИН ход: встать на b8 прямо напротив нашего короля!', en: 'Step to b6 — forcing Black’s ONLY legal move right into opposition on b8!' },
        targets: ['b8'],
      },
      { san: 'Kb8', explain: { ru: 'Цугцванг! Короли стоят ровно друг напротив друга!', en: 'Zugzwang! Kings face each other directly!' } },
      {
        san: 'Rg8#',
        explain: { ru: 'МАТ! Наш король контролирует a7, b7 и c7, а ладья ставит мат по 8-й горизонтали!', en: 'CHECKMATE! Kb6 guards a7/b7/c7 while Rg8 delivers mate!' },
        targets: ['g8', 'b6'],
      },
    ],
    practice: [
      { id: 'kr-1', label: { ru: 'Король уже на краю', en: 'King already on the edge' }, fen: '3k4/8/4K3/8/8/8/8/R7 w - - 0 1', parMoves: 9 },
      { id: 'kr-2', label: { ru: 'Полная задача из центра', en: 'Full drill from the center' }, fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', parMoves: 18 },
    ],
  },

  // =========================================================================
  // 4. TWO BISHOPS MATE
  // =========================================================================
  {
    id: 'two-bishops',
    difficulty: 2,
    color: 'w',
    pieceIcons: ['wB', 'wB'],
    name: { ru: 'Мат двумя слонами', en: 'Two Bishops Checkmate' },
    subtitle: { ru: 'Непроходимая стена из двух соседних диагоналей и выжидательный ход в углу.', en: 'The impenetrable twin-diagonal wall and corner tempo trick.' },
    memoryRule: {
      ru: 'Держи слонов РЯДОМ — они строят стену из двух диагоналей! Загони короля в любой угол с помощью своего короля, а в углу сделай выжидательный ход слоном перед матом.',
      en: 'Keep both bishops SIDE BY SIDE as a diagonal wall! Drive the king into any corner with your king, then use a waiting bishop move to avoid stalemate before mate.',
    },
    stepsChecklist: [
      { ru: 'Поставь слонов рядом в центре — вместе они отрезают короля непроходимой диагональной стеной.', en: 'Place both bishops side by side to form an impenetrable diagonal barrier.' },
      { ru: 'Подводи своего короля и сдвигай «стену слонов» вперёд, прижимая чужого короля к краю и в любой угол.', en: 'March your king up and advance the bishop wall to push the enemy king into any corner.' },
      { ru: 'Когда король в углу, а твой король рядом (например Kg6 против Kh8) — сделай выжидательный ход слоном (не ставь пат!), затем шах первым слоном и мат вторым!', en: 'Once cornered with your king close (e.g. Kg6 vs Kh8), make a waiting bishop move (don’t stalemate!), then check + mate!' },
    ],
    pitfall: {
      ru: 'В углу легко поспешить с шахом и выпустить короля — либо отнять последнее поле и поставить пат. Всегда помни про выжидательный ход слоном!',
      en: 'In the corner it’s easy to check too early (letting the king escape) or take the last square (stalemate). Use a waiting move!',
    },
    goalType: 'mate',
    previewFen: '7k/8/6K1/8/2BB4/8/8/8 b - - 0 1',
    demoStartFen: '3k4/8/3K4/8/2BB4/8/8/8 w - - 0 1',
    demoSteps: [
      {
        san: 'Bb6+',
        explain: { ru: 'Отрезаем ферзевый фланг и начинаем гнать короля в угол h8!', en: 'Cut off the queenside and start herding the king toward the h8 corner!' },
        targets: ['h8'],
      },
      { san: 'Ke8', explain: { ru: 'Единственный ход — король смещается вправо.', en: 'Only move — king shifts right.' } },
      { san: 'Ke6', explain: { ru: 'Наш король плотно держит 7-ю линию, не выпуская соперника.', en: 'Your king seals the 7th rank so the enemy cannot escape.' } },
      { san: 'Kf8', explain: { ru: 'Король вынужден идти ближе к углу.', en: 'Forced closer to the corner.' } },
      { san: 'Kf6', explain: { ru: 'Идём за ним, чтобы окончательно запереть на королевском фланге.', en: 'Follow closely to lock down the kingside.' } },
      { san: 'Ke8', explain: { ru: 'Чёрные пытаются вырваться обратно в центр — сейчас слоны их остановят!', en: 'Black tries to slip back toward the center — time for the bishops!' } },
      {
        san: 'Bb5+',
        explain: { ru: 'Белопольный слон закрывает дорогу назад и гонит короля на f8!', en: 'Light-squared bishop slams the door and drives the king back to f8!' },
      },
      { san: 'Kf8', explain: { ru: 'Король оттеснён обратно.', en: 'King pushed back.' } },
      {
        san: 'Bc5+',
        explain: { ru: 'Второй слон шагает следом — знаменитая диагональная стена прижимает короля к g8!', en: 'Second bishop steps up — the twin-diagonal wall pushes the king to g8!' },
      },
      { san: 'Kg8', explain: { ru: 'Почти в углу!', en: 'Almost in the corner!' } },
      {
        san: 'Kg6',
        explain: { ru: 'Идеальная клетка для нашего короля: все поля вокруг h8 под контролем!', en: 'Ideal square for your king — every escape around h8 is covered!' },
      },
      { san: 'Kh8', explain: { ru: 'Король в углу! ОСТОРОЖНО: ход 7.Bc4?? был бы патом!', en: 'Cornered! CAREFUL: 7.Bc4?? right now would be STALEMATE!' } },
      {
        san: 'Bd3',
        explain: { ru: 'КЛЮЧЕВОЙ ВЫЖИДАТЕЛЬНЫЙ ХОД! Не трогаем g8, просто передаём очередь хода чёрным — они обязаны выйти на g8 под наш финальный дуплет!', en: 'KEY WAITING MOVE! Keep g8 open and pass the turn — Black must step to g8 into the finishing combo!' },
        targets: ['g8'],
      },
      { san: 'Kg8', explain: { ru: 'Единственный ход чёрных.', en: 'Black’s only legal move.' } },
      {
        san: 'Bc4+',
        explain: { ru: 'Шах белопольным слоном! Поле f8 отнято слоном c5, король обязан вернуться в угол h8!', en: 'Check with the light-squared bishop! f8 is guarded by Bc5, forcing the king back to h8!' },
      },
      { san: 'Kh8', explain: { ru: 'Последний ход перед матом.', en: 'Last move before mate.' } },
      {
        san: 'Bd4#',
        explain: { ru: 'КРАСИВЕЙШИЙ МАТ ДВУМЯ СЛОНАМИ! Один слон держит g8, второй бьёт h8, король держит g7 и h7!', en: 'TEXTBOOK TWO-BISHOP MATE! One bishop seals g8, the other strikes h8, and Kg6 covers the rest!' },
        targets: ['c4', 'd4'],
      },
    ],
    practice: [
      { id: '2b-1', label: { ru: 'Король уже на 8-й линии', en: 'King already on the 8th rank' }, fen: '3k4/8/3K4/8/2BB4/8/8/8 w - - 0 1', parMoves: 11 },
      { id: '2b-2', label: { ru: 'Полная задача из центра', en: 'Full drill from the center' }, fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', parMoves: 20 },
    ],
  },

  // =========================================================================
  // 5. BISHOP + KNIGHT MATE (THE LEGENDARY W-MANEUVER!)
  // =========================================================================
  {
    id: 'bishop-knight',
    difficulty: 3,
    color: 'w',
    pieceIcons: ['wB', 'wN'],
    name: { ru: 'Мат слоном и конём', en: 'Bishop & Knight Checkmate' },
    subtitle: { ru: 'Легендарный эндшпиль: угол цвета слона и «W-манёвр» коня.', en: 'The legendary endgame: the bishop’s corner & the W-maneuver.' },
    memoryRule: {
      ru: 'Мат возможен ТОЛЬКО в углу цвета твоего слона (подсвечены бирюзовым)! Если король убежал в «неправильный» угол — веди коня зигзагом буквы W, перегоняя короля вдоль края!',
      en: 'Mate ONLY works in a corner matching your bishop’s color (highlighted in teal)! If the king hides in the wrong corner, trace a W-route with your knight to herd them across!',
    },
    stepsChecklist: [
      { ru: 'Посмотри на цвет своего слона (здесь белопольный → нужные углы a8 и h1!). Соперник всегда будет бежать в противоположный угол (h8 или a1).', en: 'Check your bishop’s color (here light-squared → target corners are a8 & h1!). Black will try to hide in h8/a1.' },
      { ru: 'Сначала оттесни чужого короля на любой край доски с помощью своего короля.', en: 'First drive the enemy king onto ANY edge of the board.' },
      { ru: 'Выгоняй короля из «неправильного» угла h8 в «правильный» угол a8 маршрутом коня по букве W: f7 → e5 → d7 → c5 → b7!', en: 'Drive the king from wrong corner h8 to right corner a8 with the knight W-route: f7 → e5 → d7 → c5 → b7!' },
      { ru: 'В углу a8 поставь своего короля на b6/c7, отними выход слоном и дай мат!', en: 'In corner a8, plant your king on b6/c7, seal the escape with the bishop, and deliver mate!' },
    ],
    pitfall: {
      ru: 'Не пытайся заматовать в углу НЕ цвета твоего слона — это математически невозможно! Всегда перегоняй короля в угол цвета слона.',
      en: 'Never try to mate in the wrong-colored corner — it is mathematically impossible! Herd the king to the bishop’s corner.',
    },
    goalType: 'mate',
    previewFen: 'k7/8/NKB5/8/8/8/8/8 b - - 0 1',
    demoStartFen: '7k/8/5K2/6N1/8/8/8/5B2 w - - 0 1',
    demoSteps: [
      {
        san: 'Nf7+',
        explain: { ru: 'СТАРТ W-МАНЁВРА (f7 → e5 → d7 → c5 → b7)! Конь выбивает короля из «неправильного» тёмного угла h8 в сторону светлого угла a8.', en: 'START OF THE W-MANEUVER (f7 → e5 → d7 → c5 → b7)! The knight kicks the king out of wrong dark corner h8 toward light corner a8.' },
        arrows: [
          { from: 'f7', to: 'e5', kind: 'idea' },
          { from: 'e5', to: 'd7', kind: 'idea' },
        ],
        targets: ['a8'],
      },
      { san: 'Kg8', explain: { ru: 'Единственный ход — король начал движение вдоль 8-й горизонтали.', en: 'Only move — the king starts shifting along the 8th rank.' } },
      {
        san: 'Bd3',
        explain: { ru: 'Слон готовится занять поле h7, чтобы НАВСЕГДА отрезать чёрному королю возврат в угол h8!', en: 'The bishop prepares Bh7 to permanently lock Black out of the h8 corner!' },
        arrows: [{ from: 'd3', to: 'h7', kind: 'idea' }],
        targets: ['a8'],
      },
      { san: 'Kf8', explain: { ru: 'Король пытается сбежать к центру — но мы к этому готовы!', en: 'King tries to flee toward the center!' } },
      {
        san: 'Bh7',
        explain: { ru: 'Дверь в угол h8 захлопнулась! Обратно на g8 чёрные уже не вернутся.', en: 'The door to h8 is slammed shut! Black can never return to g8.' },
        targets: ['a8'],
      },
      { san: 'Ke8', explain: { ru: 'Король отступает дальше на запад.', en: 'King retreats westward.' } },
      {
        san: 'Ne5',
        explain: { ru: 'ТОЧКА 2 БУКВЫ W (f7 → e5)! Конь идёт на e5, готовясь прыгнуть на d7 и отрезать поле f8.', en: 'POINT 2 OF THE W (f7 → e5)! Heading for d7 next.' },
        arrows: [{ from: 'e5', to: 'd7', kind: 'idea' }],
        targets: ['a8'],
      },
      { san: 'Kd8', explain: { ru: 'Чёрные пытаются вырваться вниз через c7 и c6 — главная хитрость защиты!', en: 'Black tries the main defensive trick: escaping downward via c7–c6!' } },
      { san: 'Ke6', explain: { ru: 'Подводим короля, отнимая поля d7 и f7.', en: 'Advance your king, taking away d7 and f7.' } },
      { san: 'Kc7', explain: { ru: 'Чёрные действительно пытаются выскочить к центру!', en: 'Black makes a break for the center!' } },
      {
        san: 'Nd7',
        explain: { ru: 'ТОЧКА 3 БУКВЫ W (e5 → d7)! Конь отнимает b6 и b8 — ловим беглеца в сеть!', en: 'POINT 3 OF THE W (e5 → d7)! Sealing off escape squares!' },
        arrows: [{ from: 'd7', to: 'c5', kind: 'idea' }],
        targets: ['a8'],
      },
      { san: 'Kc6', explain: { ru: 'Последняя попытка чёрных убежать на ферзевый фланг.', en: 'Black’s last attempt to slip out.' } },
      {
        san: 'Bd3',
        explain: { ru: 'Слон возвращается, чтобы прогнать короля с поля c6 обратно на 8-ю линию!', en: 'Bishop swings back to push the king off c6 and back to the 8th rank!' },
      },
      { san: 'Kc7', explain: { ru: 'Выхода вниз нет — король возвращается.', en: 'No way out — the king retreats.' } },
      { san: 'Bb5', explain: { ru: 'Слон и конь вместе строят непроходимый барьер — королю остаётся только 8-й ряд!', en: 'Bishop and knight build an impenetrable fence — back to the 8th rank!' } },
      { san: 'Kd8', explain: { ru: 'Король снова прижат к краю.', en: 'Pinned back on the edge.' } },
      { san: 'Kd6', explain: { ru: 'Подтягиваем своего короля вплотную.', en: 'Bring your king in tight.' } },
      { san: 'Ke8', explain: { ru: 'Чёрные метаются назад.', en: 'Black tries doubling back.' } },
      { san: 'Bc4', explain: { ru: 'Переводим слона на диагональ a2–g8 (поле f7)!', en: 'Swing the bishop to the a2–g8 diagonal (targeting f7)!' } },
      { san: 'Kd8', explain: { ru: 'Обратно на d8.', en: 'Back to d8.' } },
      {
        san: 'Bf7',
        explain: { ru: 'Слон надёжно отнимает e8 — теперь король пойдёт строго в нужный угол a8!', en: 'Bishop takes away e8 — now Black is forced straight into corner a8!' },
        targets: ['a8'],
      },
      { san: 'Kc8', explain: { ru: 'Всё ближе к углу a8!', en: 'Closer to a8!' } },
      {
        san: 'Nc5',
        explain: { ru: 'ТОЧКА 4 БУКВЫ W (d7 → c5)! Конь идёт на решающую позицию b7!', en: 'POINT 4 OF THE W (d7 → c5)! Next stop: b7!' },
        arrows: [{ from: 'c5', to: 'b7', kind: 'idea' }],
        targets: ['a8'],
      },
      { san: 'Kd8', explain: { ru: 'Последняя попытка вернуться.', en: 'Last try to turn back.' } },
      {
        san: 'Nb7+',
        explain: { ru: 'ТОЧКА 5 БУКВЫ W (c5 → b7)! W-манёвр завершён — король навсегда заперт в углу цвета слона!', en: 'POINT 5 OF THE W (c5 → b7)! W-maneuver complete — the king is trapped in the bishop’s corner!' },
        targets: ['a8'],
      },
      { san: 'Kc8', explain: { ru: 'Король оттеснён.', en: 'King pushed back.' } },
      { san: 'Kc6', explain: { ru: 'Наш король заходит на решающую позицию.', en: 'Your king steps into the mating net.' } },
      { san: 'Kb8', explain: { ru: 'Угол рядом.', en: 'Corner is right there.' } },
      { san: 'Kb6', explain: { ru: 'Встаём на b6 — отсюда наш король держит a7, b7 и c7!', en: 'Kb6 covers a7, b7, and c7!' } },
      { san: 'Kc8', explain: { ru: 'Последняя попытка выскочить.', en: 'Last gasp.' } },
      {
        san: 'Be6+',
        explain: { ru: 'Шах слоном! Вынуждаем короля вернуться в угол b8–a8.', en: 'Bishop check forces the king back into the corner!' },
      },
      { san: 'Kb8', explain: { ru: 'Единственный ход.', en: 'Only move.' } },
      { san: 'Nc5', explain: { ru: 'Освобождаем поле a6 для финального матового шаха конём!', en: 'Clear a6 for the decisive knight check!' } },
      { san: 'Ka8', explain: { ru: 'Король загнан в СВЕТЛЫЙ угол a8!', en: 'King is trapped in the LIGHT corner a8!' } },
      {
        san: 'Bd7',
        explain: { ru: 'Выжидательный ход слоном! Готовим Bc6# после шаха конём на a6.', en: 'Waiting move! Prepares Bc6# right after Na6+.' },
        targets: ['a6', 'c6'],
      },
      { san: 'Kb8', explain: { ru: 'Единственный ход чёрных.', en: 'Black’s only move.' } },
      {
        san: 'Na6+',
        explain: { ru: 'Предпоследний удар: конь загоняет короля на a8 под смертельный выстрел слона!', en: 'Penultimate blow: knight drives the king into a8 for the bishop mate!' },
      },
      { san: 'Ka8', explain: { ru: 'Неизбежно.', en: 'Forced.' } },
      {
        san: 'Bc6#',
        explain: { ru: 'ЛЕГЕНДАРНЫЙ МАТ СЛОНОМ И КОНЁМ В УГЛУ ЦВЕТА СЛОНА! Запомни W-маршрут коня: f7 → e5 → d7 → c5 → b7!', en: 'LEGENDARY BISHOP & KNIGHT MATE IN THE BISHOP’S CORNER! Remember the W-route: f7 → e5 → d7 → c5 → b7!' },
        targets: ['a8', 'c6', 'a6'],
      },
    ],
    practice: [
      {
        id: 'bn-1',
        label: { ru: 'Финал в правильном углу a8', en: 'Finish in the right corner (a8)' },
        fen: '2k5/8/2K5/2N5/4B3/8/8/8 w - - 0 1',
        parMoves: 9,
        targets: ['a8', 'h1'],
      },
      {
        id: 'bn-2',
        label: { ru: 'Перегон из «неправильного» угла h8', en: 'Herding from wrong corner (h8 → a8)' },
        fen: '7k/5N2/6K1/8/8/4B3/8/8 w - - 0 1',
        parMoves: 19,
        targets: ['a8', 'h1'],
      },
      {
        id: 'bn-3',
        label: { ru: 'Полная задача из центра', en: 'Full challenge from the center' },
        fen: '8/8/8/4k3/8/8/8/4KBN1 w - - 0 1',
        parMoves: 30,
        targets: ['a8', 'h1'],
      },
    ],
  },

  // =========================================================================
  // 6. KING + PAWN VS KING (OPPOSITION & PROMOTION)
  // =========================================================================
  {
    id: 'king-pawn',
    difficulty: 2,
    color: 'w',
    pieceIcons: ['wK', 'wP'],
    name: { ru: 'Король и пешка: оппозиция', en: 'King & Pawn: Opposition' },
    subtitle: { ru: 'Как провести пешку в ферзи и не попасть в ничью с голым королём.', en: 'How to queen a single pawn instead of letting Black hold a draw.' },
    memoryRule: {
      ru: 'Веди СВОЕГО КОРОЛЯ ВПЕРЕДИ ПЕШКИ! Захвати оппозицию (короли через 1 клетку) — и вражеский король будет обязан отойти в сторону и пропустить пешку в ферзи.',
      en: 'Lead with YOUR KING IN FRONT OF THE PAWN! Seize opposition (1 square between kings) so the defender must step aside and let your pawn queen.',
    },
    stepsChecklist: [
      { ru: 'Никогда не толкай пешку вперёд короля — сначала захвати королём «ключевые поля» на 2 клетки впереди пешки.', en: 'Never rush the pawn ahead of your king — seize the key squares ahead of the pawn with your king first.' },
      { ru: 'Когда короли встают друг напротив друга через клетку (оппозиция) и ход соперника — он вынужден уступить фланг!', en: 'When kings face each other with 1 square between them and it’s Black’s turn (opposition), they must give way!' },
      { ru: 'Если король соперника занял оппозицию, а у тебя есть запасной ход пешкой — сделай его, чтобы «передать ход» и перехватить оппозицию!', en: 'If Black holds opposition and you have a spare pawn move, push the pawn to pass the turn and flip opposition!' },
      { ru: 'Проведи пешку в ферзи и заверши партию матом ферзём и королём!', en: 'Promote to a queen and finish with the Queen & King checkmate!' },
    ],
    pitfall: {
      ru: 'Если толкать пешку без короля впереди — на 7-й горизонтали получится либо потеря пешки, либо ничейный ПАТ!',
      en: 'Pushing the pawn ahead of your king leads straight into a drawn stalemate on the 7th rank!',
    },
    goalType: 'promote_or_mate',
    previewFen: '4Q3/3K4/8/8/8/5k2/8/8 b - - 0 1',
    demoStartFen: '4k3/8/8/8/4K3/4P3/8/8 w - - 0 1',
    demoSteps: [
      {
        san: 'Ke5',
        explain: { ru: 'Главное правило! Король марширует ВПЕРЕДИ пешки, захватывая ключевые поля d6, e6, f6.', en: 'Rule #1! Your king marches IN FRONT of the pawn toward the key squares d6, e6, f6.' },
        targets: ['d6', 'e6', 'f6'],
      },
      { san: 'Ke7', explain: { ru: 'Чёрный король встал ровно напротив нашего — он пытается удержать оппозицию!', en: 'Black steps directly opposite you to hold the opposition!' } },
      {
        san: 'e4',
        explain: { ru: 'ВОЛШЕБНЫЙ ЗАПАСНОЙ ТЕМП! Поскольку мы не торопились толкать пешку, у нас есть ход e4 — теперь ход чёрных, и ОНИ обязаны уступить дорогу!', en: 'MAGIC SPARE TEMPO! Because we didn’t rush the pawn, e4 passes the turn — now Black MUST step aside!' },
        targets: ['e4'],
      },
      { san: 'Kd7', explain: { ru: 'Чёрные вынуждены уступить поле f6!', en: 'Black is forced to give up f6!' } },
      {
        san: 'Kf6',
        explain: { ru: 'Сразу обходим соперника и занимаем 6-ю горизонталь — отсюда пешка проходит при ЛЮБОЙ защите!', en: 'Outflank immediately onto the 6th rank — from here the pawn queens against ANY defense!' },
        targets: ['f6'],
      },
      { san: 'Ke8', explain: { ru: 'Чёрные пытаются встать перед пешкой.', en: 'Black tries to block in front of the pawn.' } },
      {
        san: 'Ke6',
        explain: { ru: 'Снова встаём напротив на 6-й линии — с 6-й горизонтали король сам расчищает путь до e8!', en: 'Face the king from the 6th rank — your king now clears the road all the way to e8!' },
      },
      { san: 'Kf8', explain: { ru: 'Чёрные уступают поле d7.', en: 'Black concedes d7.' } },
      {
        san: 'Kd7',
        explain: { ru: 'Наш король взял под полный контроль поле превращения e8! Теперь пешка просто бежит до конца!', en: 'Your king controls the queening square e8! Now the pawn sprints home!' },
        targets: ['e8'],
      },
      { san: 'Kf7', explain: { ru: 'Чёрные бессильны остановить пешку.', en: 'Black can’t stop the pawn.' } },
      { san: 'e5', explain: { ru: 'Шаг вперёд!', en: 'Push forward!' } },
      { san: 'Kf8', explain: { ru: 'Отчаяние.', en: 'Desperation.' } },
      { san: 'e6', explain: { ru: 'Ещё шаг!', en: 'One more step!' } },
      { san: 'Kg7', explain: { ru: 'Чёрные отходят.', en: 'Black steps away.' } },
      { san: 'e7', explain: { ru: 'До ферзя остался один шаг!', en: 'One square from promotion!' } },
      { san: 'Kf6', explain: { ru: 'Последний ход.', en: 'Last move.' } },
      {
        san: 'e8=Q',
        explain: { ru: 'ФЕРЗЬ! Теперь остаётся поставить простой мат ферзём и королём!', en: 'QUEEN! Now finish with a simple Queen & King checkmate!' },
        targets: ['e8'],
      },
    ],
    practice: [
      { id: 'kp-1', label: { ru: 'Король впереди пешки (оппозиция)', en: 'King in front of pawn (opposition)' }, fen: '4k3/8/8/8/4K3/4P3/8/8 w - - 0 1', parMoves: 18 },
      { id: 'kp-2', label: { ru: 'Обход с фланга (конь-пешка)', en: 'Outflanking on the c-file' }, fen: '2k5/8/8/8/2K5/2P5/8/8 w - - 0 1', parMoves: 19 },
    ],
  },
];
