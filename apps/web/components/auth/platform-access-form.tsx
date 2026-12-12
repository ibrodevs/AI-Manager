"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button, Field, Input } from "@all/ui";
import { setPlatformDepartments } from "@/lib/platform-access-actions";
import { platformDepartments, type Department, type platformRoles } from "@/lib/platform-roles";

export function PlatformAccessForm() {
  const t = useTranslations("platformAccess");
  const [userId, setUserId] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<{ userId: number; roles: Array<typeof platformRoles[number]> }>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return <form className="flex flex-col gap-4 rounded-lg border border-line p-4" onSubmit={(event) => {
    event.preventDefault();
    const id = Number(userId);
    start(async () => {
      setResult(undefined); setError(undefined);
      const outcome = await setPlatformDepartments(id, departments);
      if (!outcome.ok) { setError(outcome.error); return; }
      setConfirmed(false);
      setResult({ userId: id, roles: outcome.roles });
    });
  }}>
    <h2 className="font-display text-lg">{t("manage")}</h2>
    <Field htmlFor="staff-id" label={t("staffId")}><Input id="staff-id" type="text" pattern="[1-9][0-9]{0,15}" inputMode="numeric" autoComplete="off" required maxLength={16} value={userId} onChange={(event) => { setUserId(event.target.value); setConfirmed(false); }} /></Field>
    <fieldset className="flex flex-wrap gap-3">
      <legend className="mb-2 text-sm">{t("departments")}</legend>
      {platformDepartments.map((department) => <label key={department} className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={departments.includes(department)} onChange={(event) => {
          const checked = event.target.checked;
          setConfirmed(false);
          setDepartments((previous) => checked ? [...previous, department] : previous.filter((value) => value !== department));
        }} />
        {t(department)}
      </label>)}
    </fieldset>
    <p className="text-xs text-fg-muted">{t("replaceHint")}</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />{t("confirm")}</label>
    <Button variant="secondary" loading={pending} disabled={!confirmed || !/^[1-9][0-9]{0,15}$/.test(userId)} className="self-start">{t("save")}</Button>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {result && <p role="status" className="text-sm">{t("saved", { id: String(result.userId), roles: result.roles.length ? result.roles.map((role) => t(role)).join(", ") : t("none") })}</p>}
  </form>;
}
