/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as authUtils from "../authUtils.js";
import type * as chatAssistant from "../chatAssistant.js";
import type * as chatAssistantNode from "../chatAssistantNode.js";
import type * as chatConversations from "../chatConversations.js";
import type * as chatMessages from "../chatMessages.js";
import type * as chatProfiles from "../chatProfiles.js";
import type * as chatProfilesStorage from "../chatProfilesStorage.js";
import type * as invitationCodes from "../invitationCodes.js";
import type * as utils from "../utils.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  authUtils: typeof authUtils;
  chatAssistant: typeof chatAssistant;
  chatAssistantNode: typeof chatAssistantNode;
  chatConversations: typeof chatConversations;
  chatMessages: typeof chatMessages;
  chatProfiles: typeof chatProfiles;
  chatProfilesStorage: typeof chatProfilesStorage;
  invitationCodes: typeof invitationCodes;
  utils: typeof utils;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
