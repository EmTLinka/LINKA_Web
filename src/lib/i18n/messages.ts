import { JOURNEY_MESSAGES, type JourneyMessages } from '@/lib/i18n/journeyMessages'
import type { Locale } from '@/lib/i18n/locale'

/**
 * Every word My World and the Touch flow say, in each language.
 *
 * Place content (names, descriptions, hours) is not here — it comes from
 * `place_translations`. This is only the interface around it.
 */
export type Messages = BaseMessages & JourneyMessages

type BaseMessages = {
  world: {
    title: string
    /** Zero touches only — a whisper, not an empty state. */
    quiet: string
  }
  a11y: {
    world: string
    quietWorld: string
    place: (name: string, locality: string | null, date: string) => string
    enter: (name: string, nameLatin: string) => string
    backTo: (name: string) => string
    country: (name: string, nameLatin: string) => string
    localMap: (name: string, nameLatin: string) => string
    discoverable: (name: string, nameLatin: string) => string
    photo: (name: string) => string
    /** A standing pin for memories kept at a place — never a LINKA Touch. */
    memoryPin: (name: string, count: number) => string
    layer: string
  }
  /** My World's layers: verified colour and marks, journal memories, or both. */
  layers: { verified: string; memories: string; all: string }
  /** The local map's memory pins, and the sheet a pin opens. */
  memoryMap: {
    count: (n: number) => string
    about: string
    mine: string
    addHere: string
    published: string
    onlyMe: string
    noAbout: string
    /** Opens the place's own profile from its introduction. */
    openProfile: string
    /** Said once, as a memory just saved colours its place. */
    freshColour: (place: string) => string
    /** Everyone's suggestions on the same map. */
    together: (n: number) => string
    /** The eye beside it: hide or show everyone's pins on the map. */
    hideTogether: string
    showTogether: string
    suggestionPin: (name: string) => string
  }
  /** Someone's words in another language: translate in place, and back. */
  translate: { action: string; working: string; original: string; by: string; failed: string; quota: string }
  /** The way from the map into Community. */
  communityEntry: { title: string; second: string }
  /** The resting globe: a line of type, and the three ways on. */
  home: {
    tagline: string
    seeSado: string
    addMemory: string
    discoveries: string
  }
  /** An unfinished journal entry kept on this device. */
  draft: {
    notice: string
    continue: string
    dismiss: string
    resumed: string
  }
  place: {
    notVisited: string
    visitedOn: (date: string) => string
    visiting: string
    hours: string
    closed: string
    admission: string
    access: string
    asOf: (date: string) => string
    official: string
    sources: string
    /** Text is shown in another language because this one has none yet. */
    fallback: (shownIn: string) => string
    close: string
    activities: string
    /** An unconfirmed detail of a local business or a missing photograph. */
    comingSoon: string
    photoComingSoon: string
    highlightCategory: Record<'oysters' | 'sake' | 'farms' | 'food', string>
    /** The photograph before the one on screen. */
    prevPhoto: string
    /** Advances the place profile through its photograph and public memories. */
    nextPhoto: string
    /** Opens the photograph that is showing, full screen. */
    viewPhoto: string
    /** Where this photograph sits among the ones on the place. */
    photoOf: (n: number, of: number) => string
    /** The note of a memory its author offered to this place. */
    memoryPost: string
    memoryPhoto: string
  }
  language: {
    label: string
    /** Other languages, named the way this language names them (英语, 英語). */
    names: Record<Locale, string>
  }
  touch: {
    opening: string
    unavailableTitle: string
    unavailableBody: string
    signInTitle: string
    signInBody: string
    signInAction: string
    checkingIn: string
    checkedIn: string
    alreadyCheckedIn: string
    checkedInOn: (date: string) => string
    testPoint: string
    failed: string
    retry: string
    seeWorld: string
    /** The check-in is done: say so, then open that place in My World. */
    recordAndSee: string
    touchRecorded: string
    writeMemory: string
    memoryLabel: string
    memoryPlaceholder: string
    memoryPrivate: string
    saveMemory: string
    memorySaved: string
    memoryFailed: string
  }
}

const en: BaseMessages = {
  world: { title: 'My World', quiet: 'Your world appears where you touch.' },
  a11y: {
    world: 'Your world',
    quietWorld: 'Your world has not been revealed yet.',
    place: (name, locality, date) => [name, locality, `touched ${date}`].filter(Boolean).join(', '),
    enter: (name, nameLatin) => `Enter ${name}, ${nameLatin}`,
    backTo: (name) => `Back to ${name}`,
    country: (name, nameLatin) => `${name}, ${nameLatin}`,
    localMap: (name, nameLatin) => `${name}, ${nameLatin}, a hand-drawn map`,
    discoverable: (name, nameLatin) => `${name}, ${nameLatin}, not visited yet`,
    photo: (name) => `Your photo at ${name}`,
    memoryPin: (name, count) => `${count === 1 ? '1 memory' : `${count} memories`} at ${name}`,
    layer: 'Show on the map',
  },
  layers: { verified: 'LINKA', memories: 'Memories', all: 'All' },
  memoryMap: {
    count: (n) => (n === 1 ? '1 memory' : `${n} memories`),
    about: 'About this place',
    mine: 'My records',
    addHere: 'Add a memory of this place',
    published: 'Public',
    onlyMe: 'Only me',
    noAbout: 'No introduction yet.',
    freshColour: (place) => `Your memory coloured ${place}.`,
    together: (n) => (n === 1 ? '1 place found together' : `${n} places found together`),
    hideTogether: 'Hide places found together on the map',
    showTogether: 'Show places found together on the map',
    suggestionPin: (name) => `Suggested by a traveller: ${name}`,
    openProfile: 'Open profile',
  },
  translate: { action: 'Translate', working: 'Translating…', original: 'Show original', by: 'Translated by DeepL', failed: 'Could not translate. Please try again.', quota: 'Translation is unavailable for now.' },
  communityEntry: { title: 'Community', second: 'Places travellers found' },
  home: {
    tagline: 'Memories of a journey\nbecome a map.',
    seeSado: 'See Sado',
    addMemory: 'Add a memory',
    discoveries: "Everyone's discoveries",
  },
  draft: {
    notice: 'An unfinished memory is waiting',
    continue: 'Continue writing',
    dismiss: 'Discard the draft',
    resumed: 'Continuing a draft kept on this device',
  },
  place: {
    notVisited: 'Not visited yet',
    visitedOn: (date) => `Touched ${date}`,
    visiting: 'Visiting',
    hours: 'Hours',
    closed: 'Closed',
    admission: 'Admission',
    access: 'Access',
    asOf: (date) => `As of ${date} — check the official site before you go`,
    official: 'Official website',
    sources: 'Sources',
    fallback: (shownIn) => `Shown in ${shownIn} — not yet written in English.`,
    close: 'Close',
    activities: 'Things to do',
    comingSoon: 'Coming soon',
    photoComingSoon: 'Photo coming soon',
    highlightCategory: { oysters: 'Oysters', sake: 'Sake', farms: 'Farming', food: 'Food & experiences' },
    prevPhoto: 'Previous photo',
    nextPhoto: 'Next photo',
    viewPhoto: 'View this photograph',
    photoOf: (n, of) => `${n} of ${of}`,
    memoryPost: 'Shared memory',
    memoryPhoto: 'A photograph shared with this place',
  },
  language: { label: 'Language', names: { ja: 'Japanese', en: 'English', 'zh-Hans': 'Simplified Chinese' } },
  touch: {
    opening: 'Opening this place',
    unavailableTitle: 'This Touch Point is not available',
    unavailableBody: 'It may have been moved or retired.',
    signInTitle: 'Sign in to check in here',
    signInBody: 'Your visit is kept in your own world, and only you can see it.',
    signInAction: 'Sign in or create an account',
    checkingIn: 'Checking in…',
    checkedIn: 'You’ve checked in',
    alreadyCheckedIn: 'You’re already checked in here',
    checkedInOn: (date) => date,
    testPoint: 'Test Touch Point — not counted as a visit.',
    failed: 'We could not check you in. Please try again.',
    retry: 'Try again',
    seeWorld: 'See it in My World',
    recordAndSee: 'Record and see it in My World',
    touchRecorded: 'Your NFC touch was recorded',
    writeMemory: 'Write a memory',
    memoryLabel: 'Your memory',
    memoryPlaceholder: 'What did you notice here?',
    memoryPrivate: 'Only you can see this.',
    saveMemory: 'Save',
    memorySaved: 'Saved.',
    memoryFailed: 'We could not save it. Please try again.',
  },
}

const ja: BaseMessages = {
  world: { title: 'マイワールド', quiet: 'タッチした場所から、あなたの世界が現れます。' },
  a11y: {
    world: 'あなたの世界',
    quietWorld: 'あなたの世界はまだ現れていません。',
    place: (name, locality, date) => [name, locality, `${date}にタッチ`].filter(Boolean).join('、'),
    enter: (name) => `${name}に入る`,
    backTo: (name) => `${name}に戻る`,
    country: (name) => name,
    localMap: (name) => `${name}の手描き地図`,
    discoverable: (name) => `${name}、まだ訪れていません`,
    photo: (name) => `${name}で撮った写真`,
    memoryPin: (name, count) => `${name}の思い出、${count}件`,
    layer: '地図に表示するもの',
  },
  layers: { verified: 'LINKA', memories: '思い出', all: 'すべて' },
  memoryMap: {
    count: (n) => `${n}件の思い出`,
    about: '場所の紹介',
    mine: '私の記録',
    addHere: 'この場所の思い出を追加',
    published: '公開中',
    onlyMe: '自分だけ',
    noAbout: '紹介はまだありません。',
    freshColour: (place) => `あなたの思い出で、${place}に色がつきました。`,
    together: (n) => `みんなで見つけた場所 ${n}`,
    hideTogether: 'みんなで見つけた場所を地図から隠す',
    showTogether: 'みんなで見つけた場所を地図に表示',
    suggestionPin: (name) => `みんなの提案：${name}`,
    openProfile: 'プロフィールを開く',
  },
  translate: { action: '翻訳する', working: '翻訳中…', original: '原文を表示', by: 'DeepL による翻訳', failed: '翻訳できませんでした。もう一度お試しください。', quota: 'いまは翻訳できません。' },
  communityEntry: { title: 'コミュニティ', second: 'みんなが見つけた場所' },
  home: {
    tagline: '旅の記憶が、\n地図になる。',
    seeSado: '佐渡を見る',
    addMemory: '思い出を追加',
    discoveries: 'みんなの発見',
  },
  draft: {
    notice: '書きかけの思い出があります',
    continue: '続きを書く',
    dismiss: '下書きを消す',
    resumed: 'この端末に残した下書きの続きです',
  },
  place: {
    notVisited: 'まだ訪れていません',
    visitedOn: (date) => `${date}にタッチ`,
    visiting: '利用案内',
    hours: '開館時間',
    closed: '休館日',
    admission: '料金',
    access: 'アクセス',
    asOf: (date) => `${date}時点の情報です。お出かけ前に公式サイトをご確認ください。`,
    official: '公式サイト',
    sources: '出典',
    fallback: (shownIn) => `${shownIn}で表示しています（日本語の説明は準備中です）。`,
    close: '閉じる',
    activities: 'できること',
    comingSoon: '準備中',
    photoComingSoon: '写真は準備中です',
    highlightCategory: { oysters: '牡蠣', sake: '酒', farms: '農業', food: '食と体験' },
    prevPhoto: '前の写真',
    nextPhoto: '次の写真',
    viewPhoto: 'この写真を大きく見る',
    photoOf: (n, of) => `${of}枚中${n}枚目`,
    memoryPost: '公開された思い出',
    memoryPhoto: 'この場所に公開された写真',
  },
  language: { label: '言語', names: { ja: '日本語', en: '英語', 'zh-Hans': '簡体字中国語' } },
  touch: {
    opening: 'この場所を開いています',
    unavailableTitle: 'このタッチポイントは利用できません',
    unavailableBody: '移設または終了した可能性があります。',
    signInTitle: 'サインインしてチェックイン',
    signInBody: '訪れた記録は、あなただけの世界に残ります。',
    signInAction: 'サインイン・アカウント作成',
    checkingIn: 'チェックインしています…',
    checkedIn: 'チェックインしました',
    alreadyCheckedIn: 'すでにチェックインしています',
    checkedInOn: (date) => date,
    testPoint: 'テスト用タッチポイント（訪問数には含まれません）',
    failed: 'チェックインできませんでした。もう一度お試しください。',
    retry: 'もう一度',
    seeWorld: 'マイワールドで見る',
    recordAndSee: '記録してマイワールドで見る',
    touchRecorded: 'NFCタッチが記録されました',
    writeMemory: '思い出を書く',
    memoryLabel: 'あなたの思い出',
    memoryPlaceholder: 'ここで何を感じましたか？',
    memoryPrivate: 'あなただけが見られます。',
    saveMemory: '保存',
    memorySaved: '保存しました。',
    memoryFailed: '保存できませんでした。もう一度お試しください。',
  },
}

const zhHans: BaseMessages = {
  world: { title: '我的世界', quiet: '你触碰过的地方，会成为你的世界。' },
  a11y: {
    world: '你的世界',
    quietWorld: '你的世界还没有显现。',
    place: (name, locality, date) => [name, locality, `${date}触碰`].filter(Boolean).join('，'),
    enter: (name) => `进入${name}`,
    backTo: (name) => `返回${name}`,
    country: (name) => name,
    localMap: (name) => `${name}的手绘地图`,
    discoverable: (name) => `${name}，尚未到访`,
    photo: (name) => `你在${name}拍的照片`,
    memoryPin: (name, count) => `${name}的 ${count} 段回忆`,
    layer: '地图上显示',
  },
  layers: { verified: 'LINKA', memories: '回忆', all: '全部' },
  memoryMap: {
    count: (n) => `${n} 段回忆`,
    about: '地点介绍',
    mine: '我的记录',
    addHere: '添加这个地点的回忆',
    published: '公开中',
    onlyMe: '仅自己',
    noAbout: '还没有介绍。',
    freshColour: (place) => `你的回忆为${place}染上了颜色。`,
    together: (n) => `大家一起发现的地点 ${n}`,
    hideTogether: '在地图上隐藏大家一起发现的地点',
    showTogether: '在地图上显示大家一起发现的地点',
    suggestionPin: (name) => `大家的推荐：${name}`,
    openProfile: '打开地点资料',
  },
  translate: { action: '翻译', working: '翻译中…', original: '显示原文', by: '由 DeepL 翻译', failed: '翻译失败，请再试一次。', quota: '暂时无法翻译。' },
  communityEntry: { title: '社区', second: '大家发现的地方' },
  home: {
    tagline: '旅途的记忆，\n变成一张地图。',
    seeSado: '看看佐渡',
    addMemory: '添加回忆',
    discoveries: '大家的发现',
  },
  draft: {
    notice: '有一篇未写完的回忆',
    continue: '继续写',
    dismiss: '删除草稿',
    resumed: '继续写保存在这台设备上的草稿',
  },
  place: {
    notVisited: '尚未到访',
    visitedOn: (date) => `${date}触碰`,
    visiting: '参观信息',
    hours: '开放时间',
    closed: '休息日',
    admission: '费用',
    access: '交通',
    asOf: (date) => `信息截至${date}，出行前请以官方网站为准。`,
    official: '官方网站',
    sources: '信息来源',
    fallback: (shownIn) => `暂无简体中文介绍，以下以${shownIn}显示。`,
    close: '关闭',
    activities: '可以做的事',
    comingSoon: '准备中',
    photoComingSoon: '照片准备中',
    highlightCategory: { oysters: '牡蛎', sake: '酒', farms: '农业', food: '餐饮与体验' },
    prevPhoto: '上一张照片',
    nextPhoto: '下一张照片',
    viewPhoto: '查看这张照片',
    photoOf: (n, of) => `第 ${n} 张，共 ${of} 张`,
    memoryPost: '公开的回忆',
    memoryPhoto: '分享到这个地点的照片',
  },
  language: { label: '语言', names: { ja: '日语', en: '英语', 'zh-Hans': '简体中文' } },
  touch: {
    opening: '正在打开这个地方',
    unavailableTitle: '此触点暂不可用',
    unavailableBody: '它可能已被移走或停用。',
    signInTitle: '登录后签到',
    signInBody: '到访记录只会留在属于你的世界里。',
    signInAction: '登录或创建账户',
    checkingIn: '正在签到…',
    checkedIn: '已签到',
    alreadyCheckedIn: '你已在此签到',
    checkedInOn: (date) => date,
    testPoint: '测试触点——不计入到访人数。',
    failed: '签到失败，请重试。',
    retry: '重试',
    seeWorld: '在我的世界中查看',
    recordAndSee: '记录并在我的世界中查看',
    touchRecorded: 'NFC触碰已记录',
    writeMemory: '写下回忆',
    memoryLabel: '你的回忆',
    memoryPlaceholder: '在这里，你注意到了什么？',
    memoryPrivate: '仅你可见。',
    saveMemory: '保存',
    memorySaved: '已保存。',
    memoryFailed: '保存失败，请重试。',
  },
}

export const MESSAGES: Record<Locale, Messages> = {
  en: { ...en, ...JOURNEY_MESSAGES.en },
  ja: { ...ja, ...JOURNEY_MESSAGES.ja },
  'zh-Hans': { ...zhHans, ...JOURNEY_MESSAGES['zh-Hans'] },
}
