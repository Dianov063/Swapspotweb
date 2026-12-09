export type Language = "en" | "ru";

export type Area = {
  country_code: string;
  locality: string | null;
  region: string | null;
  postal_code: string | null;
};

export type Schedule = { days: number[]; start_time: string; end_time: string };
export type Profile = {
  name: string | null;
  area: Area | null;
  bio: string | null;
  languages: string[];
  experience: string | null;
  license_status: string | null;
  insured: boolean | null;
  brings_supplies: boolean | null;
  radius: number | null;
  timezone: string | null;
  availability: Schedule | null;
  payment_methods: string[];
};

export type Market = {
  code: string;
  name: string;
  currency: string;
  distance_unit: string;
  postal_required: boolean;
  postal_example: string | null;
  timezones: string[];
  payment_methods: string[];
};

export type PriceType = "fixed" | "hourly" | "starting_at" | "quote_only";
export type Service = {
  id: string;
  name: string | null;
  description: string | null;
  category_id: string | null;
  catalog_id: string | null;
  price_type: PriceType | null;
  price: string | null;
  currency: string | null;
  billing_unit: "item" | "job" | null;
  included_items: string[];
  excluded_items: string[];
  estimated_duration: string | null;
};

export type Draft = { profile: Profile; services: Service[] };
export type Published = {
  profile_url: string;
  services: { id: string; name: string; status: "added" | "already_listed" | "already_inactive" }[];
};
export type Review = {
  draft_id: string;
  revision: number;
  draft: Draft;
  helper: { full_name: string | null; currency_code: string; country_code: string; is_active: boolean } | null;
  form: {
    market_rules: Market[];
    bio_min_length: number;
    experience_options: string[];
    license_options: string[];
    price_types: PriceType[];
    languages: { code: string; english_name: string; native_name: string }[];
  };
  categories: { id: string; name: string }[];
  published: Published | null;
};
