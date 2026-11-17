// A host result kind the model may reference but never author.
export const sourceKinds = {
  ticket: {display: "ticket", validate: (result) => result?.display === "ticket" && typeof result.id === "string", needs: () => []},
};
