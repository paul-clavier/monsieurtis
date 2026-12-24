const need = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing`);
    return value;
};

export const DATABASE_URL = need("DATABASE_URL");
