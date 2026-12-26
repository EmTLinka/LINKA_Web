import { useLocale } from '@/lib/i18n/LocaleContext'
import type { Locale } from '@/lib/i18n/locale'

/**
 * The words of account creation, sign-in and onboarding.
 *
 * Kept apart from the journey's message table: these screens load with the
 * app's entry, and only these strings need to come with them.
 */
export type AuthMessages = {
  continue: { title: string; body: string; send: string }
  method: { label: string; email: string; phone: string }
  field: { email: string; phone: string }
  hint: { phoneOff: string; phoneCode: string }
  invalid: { email: string; phone: string }
  verify: { title: (where: 'email' | 'phone') => string; sentTo: string; verify: string; resend: string; resendIn: (s: number) => string; newCode: string; differentEmail: string; differentNumber: string }
  oauth: { or: string; google: string; apple: string; googleHint: string; orBelow: string }
  onboarding: {
    title: string
    body: string
    nickname: string
    nicknamePlaceholder: string
    nicknameRequired: string
    nicknameBody: string
    required: string
    ageRange: string
    nationality: string
    notSpecified: string
    gender: string
    optional: string
    avatar: string
    submit: string
    skip: string
    next: string
    back: string
    done: string
    doneSkip: string
    progress: (current: number, total: number) => string
    residence: string
    residenceHint: string
    country: string
    prefecture: string
    travel: string
    household: string
    travelOptions: Record<'rarely' | 'yearly' | 'several' | 'monthly' | 'often', string>
    householdOptions: Record<'alone' | 'partner' | 'children' | 'parents' | 'extended' | 'other', string>
    sessionExpired: string
    saveFailed: string
    loadFailed: string
    retry: string
    genders: Record<'female' | 'male' | 'non_binary' | 'prefer_not_to_say', string>
    under18: string
  }
  busy: string
  errors: {
    codeExpired: string
    codeInvalid: string
    otpDisabled: string
    noAccount: string
    rateLimited: string
    smsRateLimited: string
    invalidInput: string
    notConfirmed: string
    phoneUnavailable: string
    offline: string
    sendFailed: string
    signInFailed: string
    oauthFailed: string
    oauthUnavailable: string
    saveFailed: string
    captchaFailed: string
  }
}

const en: AuthMessages = {
  continue: { title: 'Continue', body: 'We’ll send a six-digit code. A new address starts your account. One you already use brings you back.', send: 'Send code' },
  method: { label: 'Continue with', email: 'Email', phone: 'Phone' },
  field: { email: 'Email', phone: 'Phone' },
  hint: { phoneOff: 'Phone sign-in is not switched on for LINKA yet. Please use email for now.', phoneCode: 'Include your country code.' },
  invalid: { email: 'Enter an email address we can reach you at.', phone: 'Enter your number with its country code, like +81 90 1234 5678.' },
  verify: { title: (where) => (where === 'email' ? 'Check your email' : 'Check your phone'), sentTo: 'We’ve sent a 6-digit code to', verify: 'Verify', resend: 'Resend code', resendIn: (s) => `Resend code in ${s}s`, newCode: 'A new code is on its way.', differentEmail: 'Use a different email', differentNumber: 'Use a different number' },
  oauth: { or: 'or', google: 'Continue with Google', apple: 'Continue with Apple', googleHint: 'Have Gmail or a Google account? Start here — no need to type it below.', orBelow: 'or with email / phone' },
  onboarding: {
    title: 'A little about you', body: 'The rest is optional. Skip any question you like.', nickname: 'Nickname', nicknamePlaceholder: 'What should we call you?', nicknameRequired: 'Choose a nickname so we know what to call you.', nicknameBody: 'This is the name shown when you choose to share it.',
    ageRange: 'Age range', nationality: 'Nationality', notSpecified: 'Not specified', gender: 'Gender', optional: 'optional', required: 'required', avatar: 'Avatar', submit: 'Start my journey',
    skip: 'Skip', next: 'Next', back: 'Back', done: 'Start', doneSkip: 'Start without answering',
    progress: (current, total) => `${current} of ${total}`,
    residence: 'Where do you live?', residenceHint: 'A country is enough. If you live in Japan, you can also choose a prefecture.',
    country: 'Country', prefecture: 'Prefecture', travel: 'How often do you travel?', household: 'Who do you live with?',
    travelOptions: { rarely: 'Rarely', yearly: 'Once or twice a year', several: 'A few times a year', monthly: 'About once a month', often: 'More often than that' },
    householdOptions: { alone: 'I live alone', partner: 'With a partner', children: 'With children', parents: 'With parents', extended: 'With a larger family', other: 'Another way' },
    sessionExpired: 'Your session has expired. Please sign in again.', saveFailed: 'We could not save your profile. Please try again.',
    loadFailed: 'We could not load your profile. Please try again.', retry: 'Try again',
    genders: { female: 'Female', male: 'Male', non_binary: 'Non-binary', prefer_not_to_say: 'Prefer not to say' }, under18: 'Under 18',
  },
  busy: 'Just a moment…',
  errors: {
    codeExpired: 'That code has expired. Request a new one below.', codeInvalid: 'That code is not valid. Check the six digits and try again.', otpDisabled: 'Email sign-in is not enabled for this project yet.',
    noAccount: 'A new account cannot be created with this contact right now. Continue with Google / Apple, or try a contact you already use.',
    rateLimited: 'Too many attempts. Please wait a moment and try again.', smsRateLimited: 'Too many codes sent. Please wait a moment and try again.', invalidInput: 'That does not look right. Check it and try again.',
    notConfirmed: 'This address is not confirmed yet. Request a new code.', phoneUnavailable: 'Phone sign-in is not available yet. Please use email.',
    offline: 'We could not reach LINKA. Check your connection and try again.',
    sendFailed: 'We could not send your code. Please try again.', signInFailed: 'We could not sign you in. Please try again.',
    oauthFailed: 'We could not continue with that account. Please try again.', oauthUnavailable: 'That sign-in method is not switched on for LINKA yet.',
    saveFailed: 'We could not save your password. Please try again.',
    captchaFailed: 'Please complete the check and try again.',
  },
}

const ja: AuthMessages = {
  continue: { title: '続ける', body: '6桁のコードをお送りします。新しいアドレスならアカウントが作られ、すでにあるアドレスなら、それで戻ってきます。', send: 'コードを送る' },
  method: { label: '続ける方法', email: 'メール', phone: '電話番号' },
  field: { email: 'メールアドレス', phone: '電話番号' },
  hint: { phoneOff: '電話番号でのサインインは現在準備中です。メールをご利用ください。', phoneCode: '国番号から入力してください。' },
  invalid: { email: '連絡の取れるメールアドレスを入力してください。', phone: '国番号から入力してください（例：+81 90 1234 5678）。' },
  verify: { title: (where) => (where === 'email' ? 'メールを確認してください' : 'SMSを確認してください'), sentTo: '6桁のコードを送信しました：', verify: '確認する', resend: 'コードを再送する', resendIn: (s) => `${s}秒後に再送できます`, newCode: '新しいコードを送信しました。', differentEmail: '別のメールアドレスを使う', differentNumber: '別の電話番号を使う' },
  oauth: { or: 'または', google: 'Googleで続ける', apple: 'Appleで続ける', googleHint: 'Gmail・Googleアカウントの方はこちら。下の欄に入力する必要はありません。', orBelow: 'または メール・電話番号で' },
  onboarding: {
    title: 'あなたについて', body: 'ここからは任意です。答えなくても先へ進めます。', nickname: 'ニックネーム', nicknamePlaceholder: '呼び名を教えてください', nicknameRequired: 'ニックネームを入力してください。', nicknameBody: '表示を選んだとき、この名前が使われます。',
    ageRange: '年代', nationality: '国籍', notSpecified: '指定しない', gender: '性別', optional: '任意', required: '必須', avatar: 'アバター', submit: '旅をはじめる',
    skip: 'スキップ', next: '次へ', back: '戻る', done: 'はじめる', doneSkip: '答えずにはじめる',
    progress: (current, total) => `${current} / ${total}`,
    residence: '住んでいる場所', residenceHint: '国を選んでください。日本にお住まいなら、都道府県も選べます。',
    country: '国', prefecture: '都道府県', travel: '旅行の頻度', household: '家族構成',
    travelOptions: { rarely: 'ほとんどしない', yearly: '年に1〜2回', several: '年に数回', monthly: '月に1回くらい', often: 'それ以上' },
    householdOptions: { alone: 'ひとり暮らし', partner: '夫婦・パートナーと', children: '子どもと', parents: '親と', extended: '三世代などで', other: 'その他' },
    sessionExpired: 'セッションの有効期限が切れました。もう一度サインインしてください。', saveFailed: 'プロフィールを保存できませんでした。もう一度お試しください。',
    loadFailed: 'プロフィールを読み込めませんでした。もう一度お試しください。', retry: 'もう一度試す',
    genders: { female: '女性', male: '男性', non_binary: 'ノンバイナリー', prefer_not_to_say: '回答しない' }, under18: '18歳未満',
  },
  busy: '少々お待ちください…',
  errors: {
    codeExpired: 'コードの有効期限が切れました。下から再送してください。', codeInvalid: 'コードが正しくありません。6桁の数字をご確認ください。', otpDisabled: 'このプロジェクトではメールでのサインインが有効になっていません。',
    noAccount: 'この連絡先では現在新しいアカウントを作れません。Google / Apple で続けるか、すでにお使いの連絡先をお試しください。',
    rateLimited: '試行回数が多すぎます。少し待ってからお試しください。', smsRateLimited: 'コードの送信回数が多すぎます。少し待ってからお試しください。', invalidInput: '入力内容をご確認ください。',
    notConfirmed: 'この連絡先はまだ確認されていません。新しいコードを受け取ってください。', phoneUnavailable: '電話番号でのサインインは現在ご利用いただけません。メールをご利用ください。',
    offline: 'LINKAに接続できませんでした。通信環境をご確認ください。',
    sendFailed: 'コードを送信できませんでした。もう一度お試しください。', signInFailed: 'サインインできませんでした。もう一度お試しください。',
    oauthFailed: 'このアカウントでは続行できませんでした。もう一度お試しください。', oauthUnavailable: 'このサインイン方法はまだ有効になっていません。',
    saveFailed: 'パスワードを保存できませんでした。もう一度お試しください。',
    captchaFailed: '確認を完了してから、もう一度お試しください。',
  },
}

const zhHans: AuthMessages = {
  continue: { title: '继续', body: '我们会发送一个6位验证码。新的地址会创建账户，已有的地址会回到原来的账户。', send: '发送验证码' },
  method: { label: '继续方式', email: '邮箱', phone: '手机号' },
  field: { email: '邮箱', phone: '手机号' },
  hint: { phoneOff: '手机号登录尚未开放，请先使用邮箱。', phoneCode: '请包含国家/地区代码。' },
  invalid: { email: '请输入能联系到你的邮箱地址。', phone: '请输入带国家/地区代码的号码，例如 +81 90 1234 5678。' },
  verify: { title: (where) => (where === 'email' ? '请查看邮箱' : '请查看短信'), sentTo: '6位验证码已发送至', verify: '验证', resend: '重新发送验证码', resendIn: (s) => `${s}秒后可重新发送`, newCode: '新的验证码已发送。', differentEmail: '使用其他邮箱', differentNumber: '使用其他号码' },
  oauth: { or: '或', google: '使用 Google 继续', apple: '使用 Apple 继续', googleHint: '有 Gmail 或 Google 账号的话，点这里即可，不用在下面填写。', orBelow: '或者用邮箱 / 手机号' },
  onboarding: {
    title: '关于你', body: '接下来都可以不回答，直接继续。', nickname: '昵称', nicknamePlaceholder: '我们该怎么称呼你？', nicknameRequired: '请填写昵称。', nicknameBody: '选择公开时会显示这个名字。',
    ageRange: '年龄段', nationality: '国籍', notSpecified: '不指定', gender: '性别', optional: '可选', required: '必填', avatar: '头像', submit: '开始我的旅程',
    skip: '跳过', next: '下一题', back: '返回', done: '开始', doneSkip: '不回答，直接开始',
    progress: (current, total) => `${current} / ${total}`,
    residence: '你住在哪里？', residenceHint: '选择国家即可。如果住在日本，还可以选择都道府县。',
    country: '国家或地区', prefecture: '都道府县', travel: '旅行频率', household: '家庭构成',
    travelOptions: { rarely: '几乎不旅行', yearly: '一年一两次', several: '一年数次', monthly: '大约每月一次', often: '比这更频繁' },
    householdOptions: { alone: '独自居住', partner: '和伴侣', children: '和孩子', parents: '和父母', extended: '和更多家人', other: '其他' },
    sessionExpired: '登录已过期，请重新登录。', saveFailed: '无法保存个人资料，请重试。',
    loadFailed: '无法读取个人资料，请重试。', retry: '重试',
    genders: { female: '女性', male: '男性', non_binary: '非二元', prefer_not_to_say: '不愿透露' }, under18: '18岁以下',
  },
  busy: '请稍候…',
  errors: {
    codeExpired: '验证码已过期，请在下方重新获取。', codeInvalid: '验证码不正确，请检查6位数字。', otpDisabled: '本项目尚未开启邮箱登录。',
    noAccount: '目前无法用这个联系方式创建新账户。请使用 Google / Apple 继续，或试试你已经在用的联系方式。',
    rateLimited: '尝试次数过多，请稍后再试。', smsRateLimited: '发送验证码次数过多，请稍后再试。', invalidInput: '输入内容似乎不正确，请检查后重试。',
    notConfirmed: '这个联系方式尚未验证。请获取新的验证码。', phoneUnavailable: '手机号登录暂不可用，请使用邮箱。',
    offline: '无法连接 LINKA，请检查网络后重试。',
    sendFailed: '验证码发送失败，请重试。', signInFailed: '登录失败，请重试。',
    oauthFailed: '无法使用该账户继续，请重试。', oauthUnavailable: '该登录方式尚未开启。',
    saveFailed: '密码保存失败，请重试。',
    captchaFailed: '请完成验证后再试。',
  },
}

export const AUTH_MESSAGES: Record<Locale, AuthMessages> = { en, ja, 'zh-Hans': zhHans }

export function useAuthMessages(): AuthMessages {
  return AUTH_MESSAGES[useLocale().locale]
}
