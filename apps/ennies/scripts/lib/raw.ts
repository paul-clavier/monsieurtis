/** The Assemblée's files have no published schema. */
export type Raw = any;

export const AN = "https://www.assemblee-nationale.fr/dyn";
export const list = (value: Raw): Raw[] => (value ? [value].flat() : []);
export const string = (value: Raw): string =>
    typeof value === "string" ? value : "";
