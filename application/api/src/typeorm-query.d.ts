import 'typeorm';

declare module 'typeorm' {
  interface QueryRunner {
    query<T = any[]>(
      query: string,
      parameters?: any[],
      useStructuredResult?: boolean,
    ): Promise<T>;
  }
}
