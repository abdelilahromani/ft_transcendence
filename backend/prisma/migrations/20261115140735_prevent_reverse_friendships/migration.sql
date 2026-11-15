CREATE UNIQUE INDEX "friendships_unordered_pair_key"
ON "friendships" (
  LEAST("requestor_id", "receiver_id"),
  GREATEST("requestor_id", "receiver_id")
);