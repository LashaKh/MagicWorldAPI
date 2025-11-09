declare module 'uuid' {
  export function v4(): string;
  export function v4(options: { random: number[] } | { rng(): number[] }, buffer?: number[], offset?: number): string;
  export function parse(id: string): number[];
  export function stringify(arr: ArrayLike<number>, offset?: number): string;
  export function validate(id: string): boolean;
  export function version(id: string): number;
}
