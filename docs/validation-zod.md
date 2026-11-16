# Validation with Zod

## Why runtime validation exists

TypeScript checks project source while developers build it. A network request is created outside the TypeScript compiler. Its body, URL parameters, and query strings are `unknown` in the security sense, even if Express's type declarations are permissive.

Zod validates those values at runtime and returns typed output. This prevents malformed data from reaching business logic or Prisma.

```mermaid
flowchart LR
    U[Untrusted JSON/string] --> SP[schema.safeParse]
    SP -->|success| T[Validated, typed data]
    SP -->|failure| E[400 response + field errors]
    T --> S[Service]
```

## Schemas in this project

Validators live under [`backend/src/validators/`](../backend/src/validators/). Examples include:

```ts
export const createMessageValidator = z.strictObject({
  content: z.string().trim().min(1).max(2000),
});

export const messageHistoryQueryValidator = z.strictObject({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
```

The message body must contain a non-empty trimmed string no longer than 2,000 characters. `strictObject` rejects unknown fields. Query parameters arrive as strings; `z.coerce.number()` converts a numeric string before checking integer/range rules.

Other real constraints include:

- usernames from 3 to 30 characters;
- passwords at least 8 characters during registration;
- email format via `z.email()`;
- UUID identifiers via `z.uuid()`;
- task timestamps via `z.iso.datetime()`;
- task status constrained to `TODO`, `IN_PROGRESS`, or `DONE`;
- team names/descriptions and role enums in the team validator;
- optional search/sort/pagination query fields.

## `safeParse` versus `parse`

`schema.parse(value)` throws on invalid data. Controllers use `safeParse`, which returns a discriminated result:

```ts
const result = createMessageValidator.safeParse(req.body);
if (!result.success) {
  return res.status(400).json({
    message: "Invalid message data",
    errors: z.flattenError(result.error),
  });
}
await createMessageService(conversationId, userId, result.data);
```

After the success check, `result.data` is validated and TypeScript knows its inferred type. `z.flattenError()` transforms nested Zod issues into a response-friendly structure.

## Type inference

Zod keeps runtime and compile-time contracts connected:

```ts
export type CreateMessageInput = z.infer<typeof createMessageValidator>;
```

The service accepts `CreateMessageInput`, so changing the schema also changes its inferred TypeScript contract. This reduces duplicated interfaces. It does not remove the need to parse: the inferred type exists only during compilation.

## Validation locations

The code validates at protocol boundaries:

- controllers validate HTTP body, params, and query;
- Socket.IO join handlers validate event payloads;
- Multer and file-signature checks validate avatar uploads;
- Prisma/PostgreSQL constraints provide a final persistence boundary.

Not all validation is syntactic. A UUID can be valid but unauthorized. Zod proves “this looks like an ID”; services prove “this resource exists and this user may access it.”

## Example: paginated history

For `GET .../messages?limit=25&cursor=...`:

1. `conversationIdValidator` checks the path ID.
2. `messageHistoryQueryValidator` converts `"25"` to `25` and checks the range.
3. `requireConversationAccess()` checks membership.
4. `listMessagesService()` confirms the cursor message belongs to this conversation.
5. Prisma retrieves at most `limit + 1` records.

This shows three separate validation levels: shape, authorization, and database-dependent consistency.

## Strict and non-strict schemas

Some schemas use `z.strictObject`, while others use `z.object`. A strict object rejects extra keys. A regular Zod object strips unknown keys by default. Consistency matters: clients may otherwise see different behavior across endpoints.

Task creation currently validates `teamId` and `assigneeId` as non-empty strings rather than UUIDs. Prisma will reject invalid UUID text later. This is a validation consistency opportunity; it is not evidence that unauthorized access is allowed, because task services also query membership.

Task update uses a strict object but permits an empty `{}` because every field is optional. That may produce a successful no-op update. Whether this is acceptable is a product decision.

## Validation is not sanitization or authorization

Trimming message content is a small normalization. Zod does not automatically make HTML safe. React escapes text by default, but any future HTML rendering must handle output safely.

Zod also cannot prove a user belongs to a room. That decision depends on PostgreSQL and belongs in services such as `requireConversationAccess()` and `getTeamService()`.

## Alternatives

Joi, Yup, Valibot, JSON Schema/Ajv, and handwritten checks can validate runtime data. Zod fits this TypeScript codebase because schemas and inferred types live together. A dedicated validation middleware could remove repetition from controllers, but the present inline approach makes each endpoint's parsing visible.

## Summary

TypeScript checks developers' code; Zod checks users' runtime data. TeamRoom validates at HTTP and Socket.IO boundaries, then services add resource and permission checks, and PostgreSQL supplies final relational constraints.
