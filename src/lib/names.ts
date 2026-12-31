/** "Italian Game: Giuoco Piano" belongs to "Italian Game". */
export const familyOf = (name: string) => name.split(":")[0].split(",")[0];
export const slugOf = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
