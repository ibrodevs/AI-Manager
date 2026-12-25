/** Что «нашлось» по ссылкам на втором шаге подключения: разбор сайта ещё не подключён, показываем демо-компанию */
export const DEMO_AUTOFILL = {
  links: "https://motor.kg\nhttps://2gis.kg/bishkek/firm/motor",
  found: [
    { key: "company.description", value: "Ремонт и обслуживание японских и корейских автомобилей с 2012 года.", source: "autofill_site" },
    { key: "branch.address", value: "ул. Ахунбаева, 119", source: "autofill_2gis" },
    { key: "branch.landmarks", value: "за АЗС «Газпром»", source: "autofill_2gis" },
    { key: "branch.phones", value: "+996555123456", source: "autofill_2gis" },
    { key: "payment.methods", value: "Наличные\nКарта\nQR MBank", source: "autofill_site" },
  ],
} as const;
