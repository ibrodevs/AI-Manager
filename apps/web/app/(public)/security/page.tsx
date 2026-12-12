import { ContentCards, MarketingPage, PublicLink, publicMetadata } from "@/components/public/marketing-page";

const intro = "Как устроены управление доступом, разделение данных и публикация материалов. Эта страница не заявляет внешнюю сертификацию.";
export const metadata = publicMetadata("Безопасность", intro, "/security");

export default function Security() {
  return <MarketingPage title="Безопасность" intro={intro}>
    <ContentCards entries={[
      ["Роли", "Права на данные и операции проверяются сервером. Внутренняя роль отдела не заменяет роль в компании."],
      ["Вход", "Для привилегированных ролей используется дополнительное подтверждение входа. В кабинете можно завершить сессии."],
      ["Публикация материалов", "Редактирование черновика не изменяет опубликованные сведения. Подключения внешних сервисов проверяются отдельно."],
    ]} />
    <div className="mt-7"><PublicLink href="/legal/privacy">Статус политики обработки данных</PublicLink></div>
  </MarketingPage>;
}
