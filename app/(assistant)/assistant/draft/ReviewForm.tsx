"use client";

import { cloneElement, useId, useState, type FormEvent, type ReactElement } from "react";
import type { Copy } from "./copy";
import type { Draft, PriceType, Profile, Review, Service } from "./types";

const fieldClass = "mt-1 w-full rounded-xl border border-ink/25 bg-white px-3 py-2 text-base text-ink";
const panelClass = "grid gap-4 rounded-2xl border border-ink/10 bg-white p-5 sm:p-7";
const buttonClass = "rounded-xl bg-green px-5 py-3 font-semibold text-white disabled:opacity-50";
const defaultSchedule = { days: [], start_time: "08:00", end_time: "18:00" };

function Field({ name, children }: { name: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <div>
      <label className="block text-sm font-semibold" htmlFor={id}>{name}</label>
      {cloneElement(children, { id })}
    </div>
  );
}

function toggle<T>(items: T[], value: T, checked: boolean) {
  return checked ? [...new Set([...items, value])] : items.filter((item) => item !== value);
}

function ProfileForm({ profile, form, change, t }: {
  profile: Profile;
  form: Review["form"];
  change: (patch: Partial<Profile>) => void;
  t: Copy;
}) {
  const market = form.market_rules.find(({ code }) => code === profile.area?.country_code);
  const zoneOptions = market?.timezones || [];
  const schedule = profile.availability || defaultSchedule;
  const changeArea = (patch: Partial<NonNullable<Profile["area"]>>) => {
    change({ area: { country_code: "", locality: null, postal_code: null, region: null, ...profile.area, ...patch } });
  };
  const countrySelected = (country_code: string) => {
    const next = form.market_rules.find(({ code }) => code === country_code);
    change({
      area: { country_code, locality: profile.area?.locality || null, postal_code: null, region: null },
      timezone: null,
      payment_methods: profile.payment_methods.filter((method) => next?.payment_methods.includes(method)),
    });
  };

  return (
    <section className={panelClass} aria-labelledby="helper-profile">
      <h2 className="text-xl font-semibold" id="helper-profile">{t.profile}</h2>
      <Field name={t.name}><input className={fieldClass} value={profile.name ?? ""} required maxLength={120}
        onChange={(event) => change({ name: event.target.value || null })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name={t.country}>
          <select required className={fieldClass} value={profile.area?.country_code ?? ""} onChange={(event) => countrySelected(event.target.value)}>
            <option value="">{t.choose}</option>
            {form.market_rules.map((row) => <option value={row.code} key={row.code}>{row.name}</option>)}
          </select>
        </Field>
        <Field name={t.locality}><input className={fieldClass} value={profile.area?.locality ?? ""}
          required={!profile.area?.postal_code} maxLength={120} onChange={(event) => changeArea({ locality: event.target.value || null })} /></Field>
        <Field name={t.region}><input className={fieldClass} value={profile.area?.region ?? ""}
          maxLength={120} onChange={(event) => changeArea({ region: event.target.value || null })} /></Field>
        <Field name={t.postal}><input className={fieldClass} value={profile.area?.postal_code ?? ""}
          required={market?.postal_required} placeholder={market?.postal_example || undefined}
          maxLength={25} onChange={(event) => changeArea({ postal_code: event.target.value || null })} /></Field>
        {zoneOptions.length > 1 && (
          <Field name={t.timezone}>
            <select className={fieldClass} value={profile.timezone ?? ""} onChange={(event) => change({ timezone: event.target.value || null })}>
              <option value="">{t.automatic}</option>
              {zoneOptions.map((zone) => <option value={zone} key={zone}>{zone.replaceAll("_", " ")}</option>)}
            </select>
          </Field>
        )}
        <Field name={`${t.radius} (${market?.distance_unit || "mi"})`}>
          <input className={fieldClass} type="number" min="1" max={market?.distance_unit === "km" ? 160 : 100} step="0.1"
            value={profile.radius ?? ""} placeholder={market?.distance_unit === "km" ? "8" : "5"}
            onChange={(event) => change({ radius: event.target.value ? Number(event.target.value) : null })} />
        </Field>
      </div>
      <Field name={t.bio}><textarea className={fieldClass} value={profile.bio ?? ""} minLength={form.bio_min_length}
        maxLength={1000} required rows={4} onChange={(event) => change({ bio: event.target.value || null })} /></Field>
      <Field name={t.languages}>
        <select className={fieldClass} value="" onChange={(event) => change({ languages: toggle(profile.languages, event.target.value, true) })}>
          <option value="" disabled>{t.addLanguage}</option>
          {form.languages.filter(({ code }) => !profile.languages.includes(code)).map(({ code, native_name, english_name }) => (
            <option value={code} key={code}>{native_name} {native_name !== english_name ? `(${english_name})` : ""}</option>
          ))}
        </select>
      </Field>
      {profile.languages.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {profile.languages.map((code) => (
            <li key={code}><button className="rounded-full border border-ink/20 px-3 py-1 text-sm" type="button"
              onClick={() => change({ languages: toggle(profile.languages, code, false) })}>
              {form.languages.find((item) => item.code === code)?.native_name || code} ×
            </button></li>
          ))}
        </ul>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name={t.experience}>
          <select required className={fieldClass} value={profile.experience ?? ""} onChange={(event) => change({ experience: event.target.value || null })}>
            <option value="">{t.choose}</option>
            {form.experience_options.map((value) => <option value={value} key={value}>{value}</option>)}
          </select>
        </Field>
        <Field name={t.license}>
          <select required className={fieldClass} value={profile.license_status ?? ""} onChange={(event) => change({ license_status: event.target.value || null })}>
            <option value="">{t.choose}</option>
            {form.license_options.map((value, index) => <option value={value} key={value}>{t.licenseOptions[index]}</option>)}
          </select>
        </Field>
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" checked={profile.insured ?? false}
        onChange={(event) => change({ insured: event.target.checked })} />{t.insured}</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={profile.brings_supplies ?? false}
        onChange={(event) => change({ brings_supplies: event.target.checked })} />{t.supplies}</label>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t.availability}</legend>
        <div className="flex flex-wrap gap-3">
          {t.days.map((day, index) => (
            <label key={day} className="flex items-center gap-1.5"><input type="checkbox" checked={schedule.days.includes(index)}
              onChange={(event) => {
                const days = toggle(schedule.days, index, event.target.checked);
                change({ availability: days.length ? { ...schedule, days } : null });
              }} />{day}</label>
          ))}
        </div>
      </fieldset>
      {profile.availability && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name={t.start}><input required type="time" className={fieldClass} value={schedule.start_time}
            onChange={(event) => change({ availability: { ...schedule, start_time: event.target.value } })} /></Field>
          <Field name={t.end}><input required type="time" className={fieldClass} value={schedule.end_time}
            onChange={(event) => change({ availability: { ...schedule, end_time: event.target.value } })} /></Field>
        </div>
      )}
      {market && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t.payments}</legend>
          <div className="flex flex-wrap gap-3">
            {market.payment_methods.map((method) => (
              <label key={method} className="flex items-center gap-2"><input type="checkbox" checked={profile.payment_methods.includes(method)}
                onChange={(event) => change({ payment_methods: toggle(profile.payment_methods, method, event.target.checked) })} />
                <span className="capitalize">{method.replaceAll("_", " ")}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </section>
  );
}

function ServiceForm({ service, review, currency, change, t }: {
  service: Service;
  review: Review;
  currency: string | undefined;
  change: (patch: Partial<Service>) => void;
  t: Copy;
}) {
  const charged = service.price_type !== "quote_only";
  const canChooseUnit = service.price_type === "fixed" || service.price_type === "starting_at";
  const priceCurrency = service.currency || currency;
  const lines = (value: string) => value.split("\n");
  return (
    <fieldset className={panelClass}>
      <legend className="max-w-full px-2 text-lg font-semibold">{service.name || t.serviceName}</legend>
      <Field name={t.serviceName}><input className={fieldClass} required maxLength={120} value={service.name ?? ""}
        onChange={(event) => change({ name: event.target.value || null })} /></Field>
      <Field name={t.category}>
        <select className={fieldClass} required value={service.category_id ?? ""}
          onChange={(event) => change({ category_id: event.target.value || null, catalog_id: null })}>
          <option value="">{t.choose}</option>
          {review.categories.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name={t.priceType}>
          <select className={fieldClass} required value={service.price_type ?? ""} onChange={(event) => {
            const type = event.target.value as PriceType || null;
            change({ price_type: type, price: type === "quote_only" ? null : service.price,
              billing_unit: type === "fixed" || type === "starting_at" ? service.billing_unit : null });
          }}>
            <option value="">{t.choose}</option>
            {review.form.price_types.map((type) => <option value={type} key={type}>{t.priceTypes[type]}</option>)}
          </select>
        </Field>
        {charged && (
          <Field name={`${t.price}${priceCurrency ? ` (${priceCurrency})` : ""}`}>
            <input className={fieldClass} required type="number" min="0.01" max="99999999.99" step="0.01"
              value={service.price ?? ""} onChange={(event) => change({ price: event.target.value || null })} />
          </Field>
        )}
        {canChooseUnit && (
          <Field name={t.unit}>
            <select className={fieldClass} value={service.billing_unit ?? ""} onChange={(event) => change({ billing_unit: event.target.value as Service["billing_unit"] || null })}>
              <option value="">{t.noUnit}</option>
              <option value="item">{t.units.item}</option>
              <option value="job">{t.units.job}</option>
            </select>
          </Field>
        )}
        {charged && currency && priceCurrency !== currency && (
          <Field name={t.currency}>
            <select className={fieldClass} required value="" onChange={(event) => change({ currency: event.target.value })}>
              <option value="">{t.choose}</option>
              <option value={currency}>{currency}</option>
            </select>
          </Field>
        )}
      </div>
      <Field name={t.description}><textarea className={fieldClass} required maxLength={1000} rows={3} value={service.description ?? ""}
        onChange={(event) => change({ description: event.target.value || null })} /></Field>
      <Field name={t.includes}><textarea className={fieldClass} rows={2} value={service.included_items.join("\n")}
        onChange={(event) => change({ included_items: lines(event.target.value) })} /></Field>
      <Field name={t.excludes}><textarea className={fieldClass} rows={2} value={service.excluded_items.join("\n")}
        onChange={(event) => change({ excluded_items: lines(event.target.value) })} /></Field>
    </fieldset>
  );
}

export default function ReviewForm({ review, t, busy, error, onPublish }: {
  review: Review;
  t: Copy;
  busy: boolean;
  error: string;
  onPublish: (draft: Draft) => Promise<void>;
}) {
  const [draft, setDraft] = useState(review.draft);
  const [checked, setChecked] = useState(false);
  const currency = review.helper?.currency_code
    || review.form.market_rules.find(({ code }) => code === draft.profile.area?.country_code)?.currency;
  const setProfile = (patch: Partial<Profile>) => {
    setDraft((value) => ({ ...value, profile: { ...value.profile, ...patch } }));
    setChecked(false);
  };
  const setService = (id: string, patch: Partial<Service>) => {
    setDraft((value) => ({ ...value, services: value.services.map((item) => item.id === id ? { ...item, ...patch } : item) }));
    setChecked(false);
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checked || busy) return;
    const keepNonEmpty = (items: string[]) => items.map((value) => value.trim()).filter(Boolean);
    void onPublish({ ...draft, services: draft.services.map((item) => ({
      ...item,
      included_items: keepNonEmpty(item.included_items),
      excluded_items: keepNonEmpty(item.excluded_items),
    })) });
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      {review.helper ? (
        <section className={panelClass}>
          <h2 className="text-xl font-semibold">{t.addTo}</h2>
          {review.helper.full_name && <p>{review.helper.full_name}</p>}
        </section>
      ) : <ProfileForm profile={draft.profile} form={review.form} change={setProfile} t={t} />}
      <h2 className="text-xl font-semibold">{t.services}</h2>
      {draft.services.map((service) => <ServiceForm key={service.id} service={service} review={review} currency={currency}
        change={(patch) => setService(service.id, patch)} t={t} />)}
      <label className="flex items-start gap-2 font-medium">
        <input type="checkbox" required checked={checked} className="mt-1" onChange={(event) => setChecked(event.target.checked)} />
        {review.helper ? t.confirmExisting : t.confirm}
      </label>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button className={buttonClass} disabled={busy || !checked} type="submit">{busy ? t.publishing : t.publish}</button>
    </form>
  );
}
