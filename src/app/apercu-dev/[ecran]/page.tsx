import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { CatalogTabs } from "@/components/catalog/catalog-tabs";
import { ServicesBrowser } from "@/components/catalog/services-browser";
import { ServiceForm } from "@/components/catalog/service-form";
import { EMPTY_SERVICE, toFormDefaults } from "@/components/catalog/service-form-defaults";
import { CategoryManager } from "@/components/catalog/category-manager";
import { CustomersBrowser } from "@/components/customers/customers-browser";
import { AddressesManager, ConsentsForm, CustomerIdentityForm } from "@/components/customers/customer-forms";
import { ImportWizard } from "@/components/customers/import-wizard";
import { buildDemoRows, buildFinanceDemoRows } from "@/server/demo/seed";
import { FinanceDashboardView } from "@/components/finance/dashboard-view";
import { ExpenseList, FinancialSettingsForm, ManualPaymentForm } from "@/components/finance/finance-forms";
import { periodFor, revenueSeries, summarize, type FinAppointment } from "@/lib/domain/finance";
import { appEnv } from "@/lib/env";
import { AgendaCalendar } from "@/components/agenda/agenda-calendar";
import { AppointmentForm } from "@/components/agenda/appointment-form";
import { ExceptionsManager, WeeklyHoursEditor } from "@/components/agenda/availability-editor";
import type { CalendarBackground, CalendarEvent } from "@/server/actions/agenda";
import { addDays, isoWeekdayOf, localDate, zonedToUtc } from "@/lib/domain/time";
import { offeredPlaces, totalPriceCents } from "@/lib/domain/pricing";
import { PublicBookingView } from "@/components/booking/public-booking-view";
import { ManageBookingView } from "@/components/booking/manage-booking-view";
import { BookingSettingsForm } from "@/components/settings/booking-settings-form";
import { ShareLink } from "@/components/booking/share-link";
import { TravelSettingsForm, VehicleForm, LocationGeocoder, AreaForm } from "@/components/travel/travel-forms";
import { demoFixtures } from "@/server/demo/fixtures";
import { AccountDeletionForm, NotificationSettingsForm } from "@/components/account/account-forms";
import { PlanForm } from "@/components/admin/admin-forms";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import type { PublicPage, PublicService } from "@/lib/domain/public-booking";
import type { DaySlots, PublicBooking, PublicPageView } from "@/server/services/public-booking";

/**
 * Aperçu visuel des écrans avec les données démo, SANS base de données.
 * Outil de vérification locale uniquement : 404 en production et tant que
 * MOKA_UI_PREVIEW n'est pas défini à 1.
 */
export const dynamic = "force-dynamic";

export default async function PreviewPage({ params }: { params: Promise<{ ecran: string }> }) {
  if (appEnv === "production" || process.env.MOKA_UI_PREVIEW !== "1") notFound();
  const { ecran } = await params;

  let n = 0;
  const rows = buildDemoRows("demo", () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`);
  const cats = rows.categories.map((c) => ({ id: c.id, name: c.name }));
  const services = rows.services.map((s) => {
    const places: Record<string, number | null> = {};
    for (const l of rows.service_locations.filter((l) => l.service_id === s.id)) places[l.place as string] = l.price_cents as number | null;
    const cost = (k: string) => (rows.service_costs.find((c) => c.service_id === s.id && c.kind === k)?.amount_cents as number) ?? 0;
    return {
      id: s.id as string,
      name: s.name as string,
      categoryId: s.category_id as string,
      durationMinutes: s.duration_minutes as number,
      prepMinutes: s.prep_minutes as number,
      cleanupMinutes: s.cleanup_minutes as number,
      isActive: true,
      onlineBookable: true,
      archived: false,
      pricing: {
        basePriceCents: s.base_price_cents as number,
        promoPriceCents: null,
        extraFeeCents: 0,
        vatRateBps: 0,
        places,
        depositType: s.deposit_type as "none",
        depositValue: s.deposit_value as number,
      },
      costs: { consumablesCents: cost("consumables"), productsCents: cost("products"), otherCents: cost("other") },
    };
  });
  const first = services[5];
  const customers = rows.customers.map((c, i) => ({
    id: c.id as string,
    first_name: c.first_name as string,
    last_name: c.last_name as string,
    email: c.email as string | null,
    phone: c.phone as string | null,
    city: (rows.customer_addresses.find((a) => a.customer_id === c.id && a.is_primary)?.city as string) ?? null,
    archived: false,
    source: (i % 6 === 0 ? "import" : "manual") as "manual",
    created_at: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
    updated_at: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
  }));

  // ─── Agenda (données démo générées pour aujourd'hui) ───
  const TZ = "Europe/Paris";
  const now = new Date();
  const nameOf = new Map(rows.customers.map((c) => [c.id as string, `${c.first_name} ${c.last_name}`]));
  const calEvents: CalendarEvent[] = rows.appointments.map((a) => {
    const item = rows.appointment_items.find((i) => i.appointment_id === a.id)!;
    const start = new Date(a.starts_at as string);
    return {
      id: a.id as string,
      title: item.service_name as string,
      start: start.toISOString(),
      end: new Date(start.getTime() + (a.duration_minutes as number) * 60_000).toISOString(),
      status: a.status as CalendarEvent["status"],
      place: a.place as CalendarEvent["place"],
      customer: nameOf.get(a.customer_id as string) ?? "Cliente",
      city: a.city as string | null,
    };
  });
  const calBackgrounds: CalendarBackground[] = [];
  for (let d = -21; d <= 35; d++) {
    const day = addDays(localDate(now, TZ), d);
    for (const r of rows.availability_rules.filter((x) => x.weekday === isoWeekdayOf(day))) {
      calBackgrounds.push({
        start: zonedToUtc(day, r.start_minute as number, TZ).toISOString(),
        end: zonedToUtc(day, r.end_minute as number, TZ).toISOString(),
        kind: r.place === "home" ? "hours-home" : r.place === "salon" ? "hours-salon" : "hours-any",
      });
    }
  }
  for (const e of rows.availability_exceptions) calBackgrounds.push({ start: e.starts_at as string, end: e.ends_at as string, kind: "blocked", label: e.label as string });
  const bookable = services.map((s) => {
    const prices: Record<string, number> = {};
    for (const p of offeredPlaces(s.pricing)) prices[p] = totalPriceCents(s.pricing, p);
    return { id: s.id, name: s.name, category: cats.find((c) => c.id === s.categoryId)?.name ?? null, durationMinutes: s.durationMinutes, mobilizedMinutes: s.durationMinutes + s.prepMinutes + s.cleanupMinutes, prices };
  });

  const screens: Record<string, React.ReactNode> = {
    agenda: (
      <>
        <PageHeader title="Agenda" description="Aperçu avec les rendez-vous démo." />
        <AgendaCalendar timeZone={TZ} hasRules staticData={{ events: calEvents, backgrounds: calBackgrounds }} />
      </>
    ),
    "agenda-nouveau": (
      <>
        <PageHeader title="Nouveau rendez-vous" />
        <AppointmentForm
          services={bookable}
          customers={customers.map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name}`, phone: c.phone, email: c.email }))}
          allowedPlaces={["salon", "home"]}
          defaults={{ customerId: "", serviceId: "", place: "", date: localDate(now, TZ), time: "10:00", duration: "", price: "", addressId: "", addressLine1: "", addressLine2: "", postalCode: "", city: "", notes: "" }}
        />
      </>
    ),
    horaires: (
      <>
        <PageHeader title="Horaires et disponibilités" />
        <div className="flex flex-col gap-6">
          <WeeklyHoursEditor hybrid canEdit initial={rows.availability_rules.map((r) => ({ weekday: r.weekday as number, startMinute: r.start_minute as number, endMinute: r.end_minute as number, place: r.place as "home" | "salon" | null }))} />
          <ExceptionsManager hybrid canEdit today={localDate(now, TZ)} items={[{ id: "e1", kind: "vacation", label: "Congés (fictif)", period: "Du 8 déc. 2026 au 10 déc. 2026", place: null }]} />
        </div>
      </>
    ),
    prestations: (
      <>
        <PageHeader title="Prestations" description="Aperçu avec les données démo." />
        <CatalogTabs current="services" />
        <ServicesBrowser services={services} categories={cats} canEdit />
      </>
    ),
    "prestation-nouvelle": (
      <>
        <PageHeader title="Nouvelle prestation" />
        <ServiceForm defaults={EMPTY_SERVICE} categories={cats} />
      </>
    ),
    "prestation-modifier": (
      <>
        <PageHeader title={first.name} />
        <ServiceForm
          categories={cats}
          defaults={toFormDefaults({
            id: first.id,
            name: first.name,
            category_id: first.categoryId,
            description: "Soin complet adapté à votre type de peau.",
            duration_minutes: first.durationMinutes,
            prep_minutes: first.prepMinutes,
            cleanup_minutes: first.cleanupMinutes,
            buffer_minutes: 0,
            min_notice_minutes: 1440,
            is_active: true,
            online_bookable: true,
            base_price_cents: first.pricing.basePriceCents,
            promo_price_cents: null,
            extra_fee_cents: 0,
            extra_fee_label: null,
            vat_rate_bps: 0,
            deposit_type: first.pricing.depositType,
            deposit_value: first.pricing.depositValue,
            places: first.pricing.places,
            costs: first.costs,
            photoUrl: null,
          })}
        />
      </>
    ),
    categories: (
      <>
        <PageHeader title="Prestations" />
        <CatalogTabs current="categories" />
        <CategoryManager
          canEdit
          categories={rows.categories.map((c, i) => ({
            id: c.id,
            name: c.name,
            description: c.description,
            isVisible: i !== 5,
            archived: false,
            serviceCount: services.filter((s) => s.categoryId === c.id).length,
          }))}
        />
      </>
    ),
    clientes: (
      <>
        <PageHeader title="Clientes" />
        <CustomersBrowser customers={customers} />
      </>
    ),
    "fiche-cliente": (
      <>
        <PageHeader title={`${customers[0].first_name} ${customers[0].last_name}`} />
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <CustomerIdentityForm
              defaults={{ id: customers[0].id, first_name: customers[0].first_name, last_name: customers[0].last_name, email: customers[0].email ?? "", phone: customers[0].phone ?? "", birth_date: "", notes: "Préfère les rendez-vous en fin de journée." }}
            />
          </div>
          <AddressesManager
            customerId={customers[0].id}
            addresses={rows.customer_addresses
              .filter((a) => a.customer_id === customers[0].id)
              .map((a, i) => ({ id: `a${i}`, kind: a.kind as "home", label: a.label as string | null, line1: a.line1 as string, line2: null, postal_code: a.postal_code as string, city: a.city as string, is_primary: a.is_primary as boolean, geocoded: false }))}
          />
        </div>
      </>
    ),
    consentements: (
      <div className="max-w-2xl rounded-2xl border border-border bg-card p-5">
        <ConsentsForm customerId={customers[0].id} consents={[{ channel: "email", granted: true, recorded_at: "2026-11-20T09:00:00Z" }]} />
      </div>
    ),
    import: (
      <>
        <PageHeader title="Importer des clientes" />
        <ImportWizard />
      </>
    ),
  };
  // ─── Réservation publique (Sprint 4) ───
  const f = demoFixtures;
  const publicServices: PublicService[] = services
    .filter((_, i) => f.services[i].online_bookable)
    .map((sv, i) => ({
      id: sv.id,
      category_id: sv.categoryId,
      name: sv.name,
      description: i === 4 ? "Nettoyage, gommage doux, masque éclat et modelage du visage. Idéal avant un évènement." : null,
      photo_path: null,
      duration_minutes: sv.durationMinutes,
      prep_minutes: sv.prepMinutes,
      cleanup_minutes: sv.cleanupMinutes,
      buffer_minutes: 0,
      min_notice_minutes: 0,
      deposit_type: sv.pricing.depositType,
      deposit_value: sv.pricing.depositValue,
      extra_fee_cents: 0,
      extra_fee_label: null,
      places: offeredPlaces(sv.pricing).map((pl) => ({ place: pl, price_cents: totalPriceCents(sv.pricing, pl) })),
    }));
  const salonLoc = f.locations.find((l) => l.kind === "salon")!;
  const publicPage: PublicPageView = {
    business: { ...f.business, activity_mode: "hybrid", logo_path: null, cover_path: null, description: f.settings.public_description, phone: f.settings.public_phone, email: f.settings.public_email, instagram: f.settings.public_instagram },
    settings: {
      timezone: TZ,
      booking_window_days: 60,
      slot_step_minutes: 15,
      cancellation_notice_hours: 24,
      customer_can_cancel: true,
      customer_can_reschedule: true,
      cancellation_policy: f.settings.cancellation_policy,
      booking_terms: f.settings.booking_terms,
    },
    salon: { line1: salonLoc.address_line1, line2: null, postal_code: salonLoc.postal_code, city: salonLoc.city },
    has_hours: true,
    categories: cats.map((c) => ({ id: c.id, name: c.name, description: null })),
    services: publicServices,
    logoUrl: null,
    coverUrl: null,
    photoUrls: {},
  } satisfies PublicPage & Record<string, unknown>;
  const today = localDate(now, TZ);
  const previewDays: DaySlots[] = Array.from({ length: 14 }, (_, d) => {
    const day = addDays(today, d);
    const wd = isoWeekdayOf(day);
    const mins = wd === 7 || wd === 3 ? [] : [540, 600, 645, 690, 840, 885, 930, 1005, 1050].filter((_, k) => (k + d) % 3 !== 0);
    return { day, slots: mins.map((m) => zonedToUtc(day, m, TZ).toISOString()) };
  });
  const both = publicServices.find((sv) => sv.places.length === 2 && sv.deposit_type === "none")!;
  const chosen = previewDays.find((d) => d.slots.length)!.slots[1];
  const contact = { first_name: "Nina", last_name: "Martin", email: "nina.martin@exemple.demo", phone: "06 12 34 56 78", address_line1: "3 allée des Pins", postal_code: "31000", city: "Toulouse", accept_terms: true };
  const publicScreens: Record<string, React.ReactNode> = {
    reserver: <PublicBookingView page={publicPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" />,
    "reserver-lieu": <PublicBookingView page={publicPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" preview={{ step: 1, serviceId: both.id }} />,
    "reserver-creneau": <PublicBookingView page={publicPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" preview={{ step: 2, serviceId: both.id, place: "home", days: previewDays }} />,
    "reserver-coordonnees": <PublicBookingView page={publicPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" preview={{ step: 3, serviceId: both.id, place: "home", startsAt: chosen, contact: { first_name: "Nina" } }} />,
    "reserver-recap": <PublicBookingView page={publicPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" preview={{ step: 4, serviceId: both.id, place: "home", startsAt: chosen, contact }} />,
  };
  const booking: PublicBooking = {
    id: "00000000-0000-4000-8000-000000000001",
    reference: "8F2A61C0",
    status: "confirmed",
    source: "online",
    starts_at: chosen,
    ends_at: new Date(new Date(chosen).getTime() + both.duration_minutes * 60_000).toISOString(),
    duration_minutes: both.duration_minutes,
    prep_minutes: 0,
    cleanup_minutes: 0,
    buffer_minutes: 0,
    place: "home",
    address: { line1: "3 allée des Pins", line2: null, postal_code: "31000", city: "Toulouse" },
    price_total_cents: both.places.find((p) => p.place === "home")!.price_cents,
    deposit_amount_cents: 0,
    comment: null,
    cancelled_at: null,
    customer: { first_name: "Nina", last_name: "Martin", email: "nina.martin@exemple.demo", phone: "06 12 34 56 78" },
    items: [{ service_id: both.id, name: both.name, duration_minutes: both.duration_minutes, price_cents: 0 }],
    min_notice_minutes: 0,
    business: { name: f.business.name, slug: f.business.slug, phone: f.settings.public_phone, email: f.settings.public_email, booking_enabled: true, timezone: TZ, booking_window_days: 60, slot_step_minutes: 15 },
    salon: null,
    policy: { cancellation_notice_hours: 24, customer_can_cancel: true, customer_can_reschedule: true, cancellation_policy: f.settings.cancellation_policy },
    reschedule_count: 0,
  };
  publicScreens["rdv-client"] = <ManageBookingView booking={booking} token="apercu" now={now} driver="resend" flags={{ confirmee: true }} />;
  // Sprint 5 : déplacements (tarifs publics fictifs, adresse vérifiée simulée)
  const travelPage: PublicPageView = {
    ...publicPage,
    travel: { ...f.travel.settings, enabled: true, pricing_mode: "per_km", free_above_cents: null, version: 3, areas: f.travel.areas.map((a, i) => ({ id: `z${i}`, ...a, kind: a.kind as "radius" | "postcodes" })), service_radius_km: null },
  };
  const addressCheck = {
    ok: true as const,
    geo: { lat: 43.6, lng: 1.44, postcode: "31000", label: "Rue d'Alsace-Lorraine 31000 Toulouse", expires_epoch: 0, signature: "apercu" },
    label: "Rue d'Alsace-Lorraine 31000 Toulouse",
    precise: false,
    postcode: "31000",
    city: "Toulouse",
    serviceCents: both.places.find((p) => p.place === "home")!.price_cents,
    feeCents: 500,
    feeSteps: ["7,4 km − 5 km inclus = 2,4 km × 0,50 € = 1,20 €.", "Minimum de facturation : 5,00 €."],
    zoneName: "Toulouse et première couronne",
    zoneWeekdays: null,
    distanceKm: 7.4,
  };
  publicScreens["reserver-adresse"] = <PublicBookingView page={travelPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" preview={{ step: 1, serviceId: both.id, place: "home", askAddress: true, contact: { address_line1: "Rue d'Alsace-Lorraine", postal_code: "31000", city: "Toulouse" } }} />;
  publicScreens["reserver-recap-deplacement"] = <PublicBookingView page={travelPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" preview={{ step: 4, serviceId: both.id, place: "home", startsAt: chosen, contact: { ...contact, line1: undefined, address_line1: "Rue d'Alsace-Lorraine" } as never, addressCheck }} />;
  // Sprint 6 : arrhes payées en ligne (compte Stripe actif simulé)
  const depositService = publicPage.services.find((x) => x.deposit_type !== "none" && x.places.some((p) => p.place === "salon"));
  if (depositService) {
    const payPage: PublicPageView = { ...publicPage, payment: { online: true, deposit_kind: "arrhes", deposit_terms: null } };
    publicScreens["reserver-recap-arrhes"] = <PublicBookingView page={payPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" preview={{ step: 4, serviceId: depositService.id, place: "salon", startsAt: chosen, contact }} />;
    publicScreens["reserver-liste-arrhes"] = <PublicBookingView page={payPage} now={now} idempotencyKey="00000000-0000-4000-8000-000000000000" />;
  }
  if (publicScreens[ecran]) return publicScreens[ecran];

  // Sprint 6 : finances (données fictives en mémoire, sans base)
  const fin = buildFinanceDemoRows(rows, "demo", now);
  const finAppts: FinAppointment[] = (rows.appointments as Record<string, unknown>[]).map((a) => ({
    id: a.id as string,
    startsAt: a.starts_at as string,
    status: a.status as FinAppointment["status"],
    place: a.place as "home" | "salon",
    customerId: a.customer_id as string,
    durationMinutes: a.duration_minutes as number,
    prepMinutes: a.prep_minutes as number,
    cleanupMinutes: a.cleanup_minutes as number,
    bufferMinutes: a.buffer_minutes as number,
    priceTotalCents: a.price_total_cents as number,
    items: (rows.appointment_items as Record<string, unknown>[]).filter((i) => i.appointment_id === a.id).map((i) => ({
      serviceId: i.service_id as string, serviceName: i.service_name as string, kind: "service" as const, unitPriceCents: i.unit_price_cents as number, extraFeeCents: 0,
      vatRateBps: i.vat_rate_bps as number, durationMinutes: i.duration_minutes as number, consumablesCents: i.consumables_cents as number, productsCents: i.products_cents as number, otherCostsCents: i.other_costs_cents as number,
    })),
    travel: null,
  }));
  const month = periodFor("month", now, TZ);
  const finInput = {
    period: month, now, zone: TZ,
    settings: { vatStatus: "franchise" as const, contributionRateBps: 2120, contributionBase: "revenue" as const, taxProvisionRateBps: 170, taxProvisionBase: "revenue" as const },
    appointments: finAppts,
    payments: fin.payments.map((p) => ({ id: p.id as string, appointmentId: p.appointment_id as string, kind: p.kind as "deposit", method: p.method as string, status: p.status as "succeeded", amountCents: p.amount_cents as number, feeCents: (p.fee_cents as number) ?? null, receivedAt: p.received_at as string })),
    refunds: fin.refunds.map((r) => ({ paymentId: r.payment_id as string, amountCents: r.amount_cents as number, status: r.status as string, processedAt: r.processed_at as string, createdAt: r.created_at as string })),
    payouts: fin.payouts.map((p) => ({ amountCents: p.amount_cents as number, status: p.status as string, arrivalDate: p.arrival_date as string })),
    expenses: fin.fixed_expenses.map((e, i) => ({ id: `e${i}`, label: e.label, category: e.category, amountCents: e.amount_cents, frequency: e.frequency as "monthly", startsOn: e.starts_on, endsOn: null, archivedAt: null })),
    adjustments: [],
    categories: Object.fromEntries((rows.services as Record<string, unknown>[]).map((sv) => [sv.id as string, cats.find((c) => c.id === sv.category_id)?.name ?? "Sans catégorie"])),
  };
  screens["finances-tableau-de-bord"] = <FinanceDashboardView sel={{ key: "month", from: "", to: "" }} label="mois en cours (démo)" summary={summarize(finInput)} series={revenueSeries(finInput)} />;
  screens["parametres-notifications"] = (
    <>
      <PageHeader title="Paramètres" description="Les emails envoyés automatiquement à vos clientes et à vous." />
      <SettingsTabs active="/parametres/notifications" />
      <div className="max-w-xl rounded-2xl border border-border bg-card p-5">
        <NotificationSettingsForm s={{ customer_reminder_24h: true, customer_reminder_2h: false, pro_booking_emails: true, pro_payment_emails: true, pro_daily_digest: true, pro_digest_hour: 19 }} />
      </div>
    </>
  );
  screens["parametres-compte"] = (
    <>
      <PageHeader title="Paramètres" description="Vos données et votre compte." />
      <SettingsTabs active="/parametres/compte" />
      <div className="max-w-xl rounded-2xl border border-border bg-card p-5"><AccountDeletionForm /></div>
    </>
  );
  screens["admin-offre"] = (
    <>
      <PageHeader title="Offres" description="Aperçu du formulaire d'offre (espace administrateur)." />
      <PlanForm plan={{ id: "beta", name: "Bêta gratuite", description: "Accès complet pendant la bêta.", price_cents: null, billing_interval: "month", trial_days: 0, stripe_price_id: null, features: ["Agenda et réservation en ligne", "Acomptes Stripe"], is_public: true, is_active: true, is_default: true, position: 0 }} />
    </>
  );
  screens["parametres-finances"] = (
    <>
      <PageHeader title="Paramètres" description="Votre régime, la TVA, vos cotisations estimées et vos charges fixes." />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5"><FinancialSettingsForm d={{ ...fin.settings, deposit_kind: "arrhes", deposit_terms: null }} /></div>
        <div className="flex flex-col gap-6">
          <div className="rounded-2xl border border-border bg-card p-5"><ExpenseList expenses={finInput.expenses} /></div>
          <div className="rounded-2xl border border-border bg-card p-5"><ManualPaymentForm appointmentId="00000000-0000-4000-8000-000000000001" remainingCents={4200} idempotencyKey="00000000-0000-4000-8000-000000000002" /></div>
        </div>
      </div>
    </>
  );

  screens["parametres-deplacements"] = (
    <>
      <PageHeader title="Paramètres" description="Vos trajets, votre véhicule et vos frais de déplacement." />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5">
            <LocationGeocoder kind="travel_base" label="Départ des tournées" address="Allées Jean Jaurès, 31000 Toulouse" located="Allées Jean Jaurès, Toulouse (démo)" />
            <LocationGeocoder kind="salon" label="Institut" address="Place du Capitole, 31000 Toulouse" located={null} />
          </div>
          <div className="rounded-2xl border border-border bg-card p-5"><TravelSettingsForm hasBase hasSalon d={{ ...f.travel.settings, pricing_mode: "per_km", start_point: "travel_base", return_point: "travel_base", free_above_cents: null }} /></div>
          <div className="rounded-2xl border border-border bg-card p-5"><VehicleForm vehicle={null} /></div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5"><AreaForm area={null} /></div>
      </div>
    </>
  );

  screens["parametres-reservation"] = (
    <>
      <PageHeader title="Paramètres" description="Votre page de réservation en ligne et ses règles." />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <BookingSettingsForm
            siteUrl="https://moka-agenda.vercel.app"
            defaults={{ booking_enabled: true, slug: f.business.slug, public_description: f.settings.public_description, public_phone: f.settings.public_phone, public_email: f.settings.public_email, public_instagram: f.settings.public_instagram, cancellation_policy: f.settings.cancellation_policy, booking_terms: f.settings.booking_terms, cancellation_notice_hours: 24, customer_can_cancel: true, customer_can_reschedule: true, booking_window_days: 60, slot_step_minutes: 15, notification_email: "", coverUrl: null, defaultNotificationEmail: f.business.email }}
          />
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <ShareLink url={`https://moka-agenda.vercel.app/reserver/${f.business.slug}`} title={f.business.name} />
        </div>
      </div>
    </>
  );

  const content = screens[ecran];
  if (!content) notFound();
  return <AppShell identity={{ name: "Moka Beauty Studio", logoUrl: null, subtitle: "Hybride" }}>{content}</AppShell>;
}
