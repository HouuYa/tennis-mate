/** 홈 화면에 추가: 크롬 계열은 설치 창을 띄울 수 있고, 아이폰은 사용자가 공유 메뉴에서 직접 추가해야 한다. */
interface InstallPromptEvent extends Event { prompt: () => Promise<unknown> }

let promptEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const setPrompt = (event: InstallPromptEvent | null) => {
    promptEvent = event;
    listeners.forEach(listener => listener());
};

/** 화면이 그려지기 전에 불러야 한다. 이 이벤트는 한 번만 오고 놓치면 다시 오지 않는다. */
export const watchInstallPrompt = () => {
    window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        setPrompt(e as InstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => setPrompt(null));
};

export const subscribeInstallPrompt = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};
export const getInstallPrompt = () => promptEvent;

/** 설치 창은 한 번만 쓸 수 있다 */
export const showInstallPrompt = async () => {
    const event = promptEvent;
    setPrompt(null);
    await event?.prompt();
};

export type InstallGuide = 'in-app' | 'ios' | 'android' | null;

/** 설치 창을 띄울 수 없을 때 보여 줄 안내. null이면 안내할 방법이 없다(PC 등). */
export const getInstallGuide = (userAgent: string, touchPoints: number): InstallGuide => {
    // 아이패드는 자신을 맥이라고 알린다
    const ios = /iPhone|iPad|iPod/.test(userAgent) || /Macintosh/.test(userAgent) && touchPoints > 1;
    if (!ios && !/Android/.test(userAgent)) return null;
    if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(userAgent)) return 'in-app';
    return ios ? 'ios' : 'android';
};

export const isInstalled = () =>
    window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
