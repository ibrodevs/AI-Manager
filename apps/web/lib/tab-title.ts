import { getTranslations } from "next-intl/server";

/** Заголовок вкладки браузера на языке интерфейса; у разделов кабинета — то же название, что в меню */
export const tabTitle = (key: string) => async () => ({ title: (await getTranslations())(key) });
