export const countries = [
  { code: "TR", name: "Türkiye" },
  { code: "AZ", name: "Azerbaycan" },
  { code: "US", name: "ABD" },
  { code: "GB", name: "Birleşik Krallık" },
  { code: "DE", name: "Almanya" },
  { code: "FR", name: "Fransa" },
  { code: "NL", name: "Hollanda" },
  { code: "BE", name: "Belçika" },
  { code: "CH", name: "İsviçre" },
  { code: "AT", name: "Avusturya" },
  { code: "IT", name: "İtalya" },
  { code: "ES", name: "İspanya" },
  { code: "GR", name: "Yunanistan" },
  { code: "CY", name: "Kıbrıs" },
  { code: "CA", name: "Kanada" },
  { code: "AU", name: "Avustralya" },
  { code: "JP", name: "Japonya" },
  { code: "KR", name: "Güney Kore" },
  { code: "RU", name: "Rusya" },
  { code: "UA", name: "Ukrayna" },
] as const;

export type CountryCode = (typeof countries)[number]["code"];

export function isCountryCode(value: unknown): value is CountryCode {
  return (
    typeof value === "string" &&
    countries.some((country) => country.code === value)
  );
}
