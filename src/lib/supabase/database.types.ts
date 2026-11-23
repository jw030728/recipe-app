import type { PublicRecipe } from "@/features/community/types";
import type { PrivateRecipe, RecipeDraft } from "@/features/my-recipes/domain";
// Describes the checked-in migration, not a claim that the remote DB was migrated.
// Replace with Supabase-generated types after applying and reviewing the schema.
type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};
type Owned = { user_id: string; created_at: string };
export type Profile = Owned & {
  display_name: string | null;
  updated_at: string;
};
export type Database = {
  public: {
    Tables: {
      recipe_public_media: Table<
        {
          path: string;
          user_id: string;
          recipe_id: string;
          created_at: string;
        },
        { path: string; user_id: string; recipe_id: string }
      >;
      user_recipes: Table<
        PrivateRecipe,
        {
          id?: string;
          user_id: string;
          document: RecipeDraft;
          photo_path?: string | null;
          visibility?: "private" | "public";
          public_photo_path?: string | null;
        }
      >;
      profiles: Table<
        Profile,
        { user_id: string; display_name?: string | null }
      >;
      pantry_items: Table<
        Owned & {
          ingredient_key: string;
          ingredient_id: string | null;
          name: string;
          updated_at: string;
        },
        {
          user_id: string;
          name: string;
          ingredient_key?: string;
          ingredient_id?: string | null;
        }
      >;
      saved_recipes: Table<
        Owned & { recipe_id: string },
        { user_id: string; recipe_id: string }
      >;
      browser_imports: Table<
        Owned & { import_id: string },
        { user_id: string; import_id: string }
      >;
      user_preferences: Table<
        Owned & {
          schema_version: number;
          cuisines: string[];
          skill: string | null;
          foods: string[];
          avoided_ingredients: string[];
          allergies: string[];
          allergy_consent: boolean;
          allergy_consent_at: string | null;
          allergy_notice_version: number | null;
          onboarding_status: string;
          completed_at: string | null;
          skipped_at: string | null;
          updated_at: string;
        },
        {
          user_id: string;
          schema_version?: number;
          cuisines?: string[];
          skill?: string | null;
          foods?: string[];
          avoided_ingredients?: string[];
          allergies?: string[];
          allergy_consent?: boolean;
          allergy_notice_version?: number | null;
          onboarding_status?: string;
        }
      >;
      ingredient_definitions: Table<
        { id: string; canonical_name: string; aliases: string[] },
        { id: string; canonical_name: string; aliases?: string[] }
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      begin_recipe_import: {
        Args: Record<string, never>;
        Returns: { allowed: boolean; lease?: string; reason?: string };
      };
      end_recipe_import: { Args: { p_lease: string }; Returns: undefined };
      community_summaries: {
        Args: { p_ids: string[] };
        Returns: import("@/features/community/use-summaries").Summary[];
      };
      community_state: {
        Args: { p_id: string; p_offset?: number };
        Returns:
          import("@/features/community/interactions").InteractionState | null;
      };
      community_write: {
        Args: {
          p_id: string;
          p_action: string;
          p_body?: string;
          p_comment?: string;
        };
        Returns: undefined;
      };
      saved_community_recipes: {
        Args: { p_offset?: number };
        Returns: PublicRecipe[];
      };

      browse_public_recipes: {
        Args: {
          p_id?: string;
          p_query?: string;
          p_category?: string;
          p_sort?: string;
          p_offset?: number;
        };
        Returns: PublicRecipe[];
      };
      import_browser_data: {
        Args: {
          p_import_id: string;
          p_pantry: string[];
          p_saved_recipe_ids: string[];
        };
        Returns: { already_imported: boolean };
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
