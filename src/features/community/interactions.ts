export type InteractionState = {
  likes: number;
  liked: boolean;
  saved: boolean;
  ownRecipe: boolean;
  comments: {
    id: string;
    body: string;
    createdAt: string;
    author: string;
    mine: boolean;
  }[];
};
