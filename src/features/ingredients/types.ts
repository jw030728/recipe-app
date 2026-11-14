export interface Ingredient {
  id: string;
  canonicalName: string;
  aliases: readonly string[];
}

export interface IngredientRepository {
  list(): Promise<Ingredient[]>;
}

export interface IngredientDictionary {
  resolve(value: string): Ingredient | undefined;
  canonicalize(value: string): string;
  key(value: string): string;
  search(query: string, limit?: number): Ingredient[];
}
