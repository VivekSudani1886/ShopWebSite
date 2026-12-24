declare module 'bcrypt' {
  export function hash(data: string | Buffer, saltOrRounds: string | number): Promise<string>;
  export function compare(data: string | Buffer, encrypted: string): Promise<boolean>;
  const bcryptDefault: {
    hash: typeof hash;
    compare: typeof compare;
  };
  export default bcryptDefault;
}

