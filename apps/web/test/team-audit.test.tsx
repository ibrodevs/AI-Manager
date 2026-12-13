import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import { TeamManager } from "@/components/organization/team-manager";
import type { OrgAudit, OrgOption } from "@/lib/organization-types";
import ru from "@/messages/ru.json";
import ky from "@/messages/ky.json";

const id = "cf093d56-48fc-459a-a03e-f0c3c4da856a";
const target = { id, name: "Айдана" };
const other = { id: "6d42df86-20b9-4a3c-b038-f9368c9241a7", name: "Тимур" };
const event = { id: "entry", actorName: "Автор", action: "team.update", entity: id, createdAt: "2026-12-01T09:00:00Z" };

function render(row: OrgAudit, members: OrgOption[], locale = "ru") {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === "ru" ? ru : ky} timeZone="UTC">
      <TeamManager companyId="fixture" search="" offset={0}
        options={{ members, branches: [], services: [], phoneNumbers: [] }}
        data={{ view: "audit", page: { results: [row], count: 1, previous: null, next: null } }} />
    </NextIntlClientProvider>,
  );
}

it.each(["team.update", "team.role_changed"])("adds a current name, not a historical attribution, for %s", action => {
  const row = { ...event, action };
  const html = render(row, [other, target]);
  expect(html).toContain("Текущее имя сотрудника: Айдана");
  expect(html).toContain("Автор · " + id + " · 2026-12-01 09:00:00Z");
  expect(html).not.toContain(other.name);
  expect(render(row, [target, other], "ky")).toContain("Кызматкердин учурдагы аты: Айдана");
});

it("keeps plain history for missing, ambiguous, or unrelated targets", () => {
  for (const members of [[], [other], [target, { ...target, name: other.name }], [{ id, name: "only@example.invalid" }]]) {
    const html = render(event, members);
    expect(html).toContain(id);
    expect(html).not.toContain("Текущее имя сотрудника:");
    expect(html).not.toContain("only@example.invalid");
  }
  for (const action of ["team.invite", "team.accept_invite", "team.access_removed", "company.update"]) {
    expect(render({ ...event, action }, [target])).not.toContain(target.name);
  }
  expect(render({ ...event, entity: id.slice(0, 8) }, [target])).not.toContain(target.name);
  expect(render({ ...event, entityId: other.id }, [target, other])).not.toContain(target.name);
});
