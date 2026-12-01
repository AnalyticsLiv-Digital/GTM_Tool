// import { GTMHealthData, HealthCheckResult, AffectedItem } from "./types";

// // =====================================================
// // TYPES
// // =====================================================

// type GTMItem = Record<string, unknown>;
// type AssetType = "tags" | "triggers" | "variables";
// type Severity = "HIGH" | "MEDIUM" | "LOW";

// // =====================================================
// // BASIC HELPERS
// // =====================================================

// const getString = (obj: GTMItem, key: string): string => {
//   const value = obj[key];
//   return typeof value === "string" ? value : "";
// };

// const getArray = (obj: GTMItem, key: string): unknown[] => {
//   const value = obj[key];
//   return Array.isArray(value) ? value : [];
// };

// const getObject = (obj: GTMItem, key: string): GTMItem | null => {
//   const value = obj[key];
//   return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as GTMItem) : null;
// };

// /** GTM normally returns paused as a boolean, but tolerate "true" strings too. */
// const isPaused = (item: GTMItem): boolean => item.paused === true || item.paused === "true";

// const isItem = (v: unknown): v is GTMItem => typeof v === "object" && v !== null && !Array.isArray(v);

// const getType = (obj: GTMItem): string => getString(obj, "type").trim().toLowerCase();
// const getName = (obj: GTMItem): string => getString(obj, "name").trim();
// const getTagId = (tag: GTMItem): string => getString(tag, "tagId");
// const getTriggerId = (trigger: GTMItem): string => getString(trigger, "triggerId");
// const getVariableId = (variable: GTMItem): string => getString(variable, "variableId");

// // =====================================================
// // PARAMETER HELPERS
// // =====================================================

// const getParameters = (obj: GTMItem): GTMItem[] => getArray(obj, "parameter").filter(isItem);
// const getParameter = (obj: GTMItem, key: string): GTMItem | undefined =>
//   getParameters(obj).find((parameter) => getString(parameter, "key") === key);
// const getParamValue = (obj: GTMItem, key: string): string => {
//   const parameter = getParameter(obj, key);
//   return parameter ? getString(parameter, "value") : "";
// };

// /** Every string found anywhere in a value (keys, values, nested lists/maps). */
// const collectStrings = (value: unknown, out: Set<string> = new Set<string>()): Set<string> => {
//   if (typeof value === "string") out.add(value);
//   else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
//   else if (value && typeof value === "object") Object.values(value as Record<string, unknown>).forEach((v) => collectStrings(v, out));
//   return out;
// };

// // =====================================================
// // ID HELPERS
// // =====================================================

// const getFiringTriggerIds = (tag: GTMItem): string[] =>
//   getArray(tag, "firingTriggerId").filter((id): id is string => typeof id === "string" && Boolean(id.trim()));

// const getBlockingTriggerIds = (tag: GTMItem): string[] =>
//   getArray(tag, "blockingTriggerId").filter((id): id is string => typeof id === "string" && Boolean(id.trim()));

// // =====================================================
// // GTM URL HELPERS
// // =====================================================

// const gtmBase = (accountId: string, containerId: string, workspaceId: string) =>
//   `https://tagmanager.google.com/#/container/accounts/${accountId}/containers/${containerId}/workspaces/${workspaceId}`;

// const buildGTMListUrl = (type: AssetType, accountId: string, containerId: string, workspaceId: string): string =>
//   `${gtmBase(accountId, containerId, workspaceId)}/${type}`;

// const buildGTMEditUrl = (type: AssetType, accountId: string, containerId: string, workspaceId: string, id: string): string =>
//   `${gtmBase(accountId, containerId, workspaceId)}/${type}/${id}/edit`;

// // =====================================================
// // AFFECTED ITEM HELPERS
// // =====================================================

// const getAssetId = (item: GTMItem): string => getTagId(item) || getTriggerId(item) || getVariableId(item);

// const mapToAffectedItem = (item: GTMItem, type: AssetType, data: GTMHealthData): AffectedItem => {
//   const id = getAssetId(item);
//   return {
//     name: getName(item) || "Unnamed",
//     id,
//     editUrl: id ? buildGTMEditUrl(type, data.accountId, data.containerId, data.workspaceId, id) : undefined,
//   };
// };

// const mapTags = (tags: GTMItem[], data: GTMHealthData): AffectedItem[] => tags.map((t) => mapToAffectedItem(t, "tags", data));
// const mapTriggers = (triggers: GTMItem[], data: GTMHealthData): AffectedItem[] => triggers.map((t) => mapToAffectedItem(t, "triggers", data));
// const mapVariables = (variables: GTMItem[], data: GTMHealthData): AffectedItem[] => variables.map((v) => mapToAffectedItem(v, "variables", data));

// // =====================================================
// // BUILT-IN GTM TRIGGERS
// // =====================================================

// const BUILT_IN_TRIGGER_IDS = new Set<string>(["2147479553", "2147479572", "2147479573"]);
// const BUILT_IN_ALL_PAGES_LIKE_TRIGGER_IDS = new Set<string>(["2147479553", "2147479572"]);
// const CONSENT_INITIALIZATION_TRIGGER_ID = "2147479573";

// const isBuiltInTriggerId = (id: string): boolean => BUILT_IN_TRIGGER_IDS.has(id);
// const isBuiltInAllPagesTriggerId = (id: string): boolean => BUILT_IN_ALL_PAGES_LIKE_TRIGGER_IDS.has(id);

// // =====================================================
// // TRIGGER HELPERS
// // =====================================================

// const getTriggerById = (data: GTMHealthData, triggerId: string): GTMItem | undefined =>
//   data.triggers.find((trigger) => getTriggerId(trigger) === triggerId);

// const getTriggerNamesForTag = (tag: GTMItem, data: GTMHealthData): string[] =>
//   getFiringTriggerIds(tag)
//     .map((id) => getTriggerById(data, id))
//     .filter((trigger): trigger is GTMItem => Boolean(trigger))
//     .map((trigger) => getName(trigger).toLowerCase());

// const triggerNameLooksLikeAllPages = (name: string): boolean => {
//   const n = name.trim().toLowerCase();
//   return n === "all pages" || n.includes("all pages") || n.includes("initialization");
// };

// const firesOnAllPagesOrInitialization = (tag: GTMItem, data: GTMHealthData): boolean => {
//   if (getFiringTriggerIds(tag).some(isBuiltInAllPagesTriggerId)) return true;
//   return getTriggerNamesForTag(tag, data).some(triggerNameLooksLikeAllPages);
// };

// // =====================================================
// // CLASSIFICATION HELPERS
// // =====================================================

// const NON_GA4_GOOGTAG_PREFIXES = ["aw-", "dc-", "gtag-", "gtm-", "ua-"];

// const isGA4ConfigTag = (tag: GTMItem): boolean => {
//   const type = getType(tag);
//   if (type === "gaawc") return true;
//   if (type === "googtag") {
//     const tagId = getParamValue(tag, "tagId").trim().toLowerCase();
//     return Boolean(tagId) && !NON_GA4_GOOGTAG_PREFIXES.some((prefix) => tagId.startsWith(prefix));
//   }
//   return false;
// };

// const isGA4EventTag = (tag: GTMItem): boolean => getType(tag) === "gaawe";

// const isGoogleAdsTag = (tag: GTMItem): boolean => {
//   const type = getType(tag);
//   if (type === "awct" || type === "sp") return true;
//   if (type !== "googtag") return false;
//   return getParamValue(tag, "tagId").trim().toLowerCase().startsWith("aw-");
// };

// const isConversionLinkerTag = (tag: GTMItem): boolean => getType(tag) === "gclidw";

// const isPurchaseTag = (tag: GTMItem): boolean => {
//   const name = getName(tag).toLowerCase();
//   const eventName = getParamValue(tag, "eventName").trim().toLowerCase();
//   return name.includes("purchase") || eventName === "purchase";
// };

// const isAnalyticsTag = (tag: GTMItem): boolean => isGA4ConfigTag(tag) || isGA4EventTag(tag);

// const MARKETING_TYPES = ["fls", "flc", "baut", "floodlight", "marketing", "adwords", "adroll", "facebook", "linkedin", "twitter", "pinterest", "tiktok"];
// const MARKETING_NAME_HINTS = ["meta pixel", "facebook", "linkedin", "tiktok", "pinterest", "twitter", "bing", "floodlight"];

// const isMarketingTag = (tag: GTMItem): boolean => {
//   const type = getType(tag);
//   const name = getName(tag).toLowerCase();
//   return (
//     isGoogleAdsTag(tag) ||
//     MARKETING_TYPES.some((t) => type === t || (t.length > 3 && type.includes(t))) ||
//     (type === "html" && MARKETING_NAME_HINTS.some((hint) => name.includes(hint)))
//   );
// };

// const isCustomHTMLTag = (tag: GTMItem): boolean => getType(tag) === "html";
// const isCustomJavaScriptVariable = (variable: GTMItem): boolean => getType(variable) === "jsm";

// /** GA4 config measurement ID can live in "tagId", "measurementId" or "measurementIdOverride". */
// const getMeasurementId = (tag: GTMItem): string =>
//   (getParamValue(tag, "tagId") || getParamValue(tag, "measurementId") || getParamValue(tag, "measurementIdOverride")).trim();

// // =====================================================
// // VARIABLE REFERENCE HELPERS
// // =====================================================

// const extractVariableReferences = (value: unknown): string[] => {
//   if (typeof value !== "string") return [];
//   const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
//   const references: string[] = [];
//   let match: RegExpExecArray | null;
//   while ((match = regex.exec(value)) !== null) {
//     const name = match[1].trim();
//     if (name) references.push(name);
//   }
//   return references;
// };

// const extractReferencesFromObject = (value: unknown): string[] => {
//   const references: string[] = [];
//   const visit = (current: unknown): void => {
//     if (typeof current === "string") references.push(...extractVariableReferences(current));
//     else if (Array.isArray(current)) current.forEach(visit);
//     else if (typeof current === "object" && current !== null) Object.values(current as Record<string, unknown>).forEach(visit);
//   };
//   visit(value);
//   return references;
// };

// // =====================================================
// // BUILT-IN VARIABLE NAMES
// // =====================================================

// const BUILT_IN_VARIABLE_NAMES = new Set(
//   [
//     "_event", "Event", "Page Hostname", "Page Path", "Page URL", "Referrer",
//     "Click Classes", "Click Element", "Click ID", "Click Target", "Click Text", "Click URL",
//     "Form Classes", "Form Element", "Form ID", "Form Target", "Form Text", "Form URL",
//     "History Source", "History New URL Fragment", "History New State", "History Old URL Fragment", "History Old State",
//     "Random Number", "Container ID", "Container Version", "Debug Mode", "Environment Name", "HTML ID",
//     "Error Message", "Error URL", "Error Line",
//     "Video Current Time", "Video Duration", "Video Percent", "Video Provider", "Video Status", "Video Title", "Video URL", "Video Visible",
//     "Scroll Depth Threshold", "Scroll Depth Units", "Scroll Direction",
//     "Percent Visible", "On-Screen Duration",
//   ].map((name) => name.toLowerCase())
// );

// const isBuiltInVariableName = (name: string): boolean => BUILT_IN_VARIABLE_NAMES.has(name.trim().toLowerCase());

// // =====================================================
// // USAGE HELPERS
// // =====================================================

// const getAllVariableReferences = (data: GTMHealthData): Set<string> => {
//   const references = new Set<string>();
//   [...data.tags, ...data.triggers, ...data.variables].forEach((item) =>
//     extractReferencesFromObject(item).forEach((reference) => references.add(reference))
//   );
//   return references;
// };

// const getMissingVariableReferences = (data: GTMHealthData): Set<string> => {
//   const defined = new Set(data.variables.map(getName).filter(Boolean).map((n) => n.toLowerCase()));
//   const missing = new Set<string>();
//   getAllVariableReferences(data).forEach((reference) => {
//     if (isBuiltInVariableName(reference)) return;
//     if (!defined.has(reference.toLowerCase())) missing.add(reference);
//   });
//   return missing;
// };

// const objectContainsMissingVariable = (item: GTMItem, missing: Set<string>): boolean => {
//   const lower = new Set(Array.from(missing).map((m) => m.toLowerCase()));
//   return extractReferencesFromObject(item).some((reference) => lower.has(reference.toLowerCase()));
// };

// /** Names of tags that are used as setup/teardown tags (they legitimately have no trigger). */
// const getSequencedTagNames = (data: GTMHealthData): Set<string> => {
//   const names = new Set<string>();
//   data.tags.forEach((tag) => {
//     ["setupTag", "teardownTag"].forEach((key) =>
//       getArray(tag, key).forEach((entry) => {
//         if (isItem(entry)) {
//           const n = getString(entry, "tagName").trim().toLowerCase();
//           if (n) names.add(n);
//         }
//       })
//     );
//   });
//   return names;
// };

// // =====================================================
// // CONSENT HELPERS
// // =====================================================

// /** "notSet" means nothing is configured, so it must NOT count as configured. */
// const hasConfiguredConsentSettings = (tag: GTMItem): boolean => {
//   const settings = getObject(tag, "consentSettings");
//   if (!settings) return false;
//   const status = getString(settings, "consentStatus").trim().toLowerCase().replace(/[_\s]/g, "");
//   return Boolean(status) && status !== "notset";
// };

// const isConsentRelatedTag = (tag: GTMItem): boolean => {
//   const type = getType(tag);
//   const name = getName(tag).toLowerCase();
//   return type.includes("consent") || name.includes("consent") || name.includes("cmp");
// };

// const hasConsentInitializationTrigger = (tag: GTMItem, data: GTMHealthData): boolean => {
//   if (getFiringTriggerIds(tag).includes(CONSENT_INITIALIZATION_TRIGGER_ID)) return true;
//   return getTriggerNamesForTag(tag, data).some((name) => name.includes("consent initialization"));
// };

// // =====================================================
// // REGEX / TRIGGER FILTER HELPERS
// // =====================================================

// const isBroadRegex = (value: string): boolean => {
//   const n = value.trim().replace(/^\/|\/$/g, "").toLowerCase();
//   return n === ".*" || n === "^.*$" || n === ".+" || n === "^.+$";
// };

// /** Trigger conditions are stored in filter / customEventFilter / autoEventFilter, each with parameter[] (arg0, arg1). */
// const getTriggerConditions = (trigger: GTMItem): GTMItem[] =>
//   ["filter", "customEventFilter", "autoEventFilter"].flatMap((key) => getArray(trigger, key).filter(isItem));

// const conditionValues = (condition: GTMItem): string[] =>
//   getParameters(condition).map((p) => getString(p, "value")).filter(Boolean);

// // =====================================================
// // NAME HELPERS
// // =====================================================

// const findDuplicateGroups = (items: GTMItem[]): GTMItem[][] => {
//   const groups = new Map<string, GTMItem[]>();
//   items.forEach((item) => {
//     const name = getName(item);
//     if (!name) return;
//     const existing = groups.get(name) || [];
//     existing.push(item);
//     groups.set(name, existing);
//   });
//   return Array.from(groups.values()).filter((group) => group.length > 1);
// };

// // =====================================================
// // PURCHASE PARAMETER HELPERS
// // =====================================================

// /**
//  * GA4 event parameters are stored inside nested lists/maps (eventSettingsTable),
//  * so look through the whole parameter tree. If "Send Ecommerce data" is on,
//  * the values come from the dataLayer and nothing is missing.
//  */
// const getMissingPurchaseParameters = (tag: GTMItem): string[] => {
//   if (getParamValue(tag, "sendEcommerceData").toLowerCase() === "true") return [];
//   const strings = collectStrings(tag["parameter"]);
//   return ["transaction_id", "value", "currency", "items"].filter((key) => !strings.has(key));
// };

// // =====================================================
// // RULE FACTORY
// // =====================================================

// type RuleOutcome = {
//   passed: boolean;
//   tags?: GTMItem[];
//   triggers?: GTMItem[];
//   variables?: GTMItem[];
//   recommendation?: string;
// };

// const defineRule = (
//   id: string,
//   title: string,
//   description: string,
//   severity: Severity,
//   links: AssetType[],
//   run: (data: GTMHealthData) => RuleOutcome
// ) => ({
//   id,
//   title,
//   description,
//   severity,
//   check: (data: GTMHealthData): HealthCheckResult => {
//     const outcome = run(data);
//     const gtmLinks: Record<string, string> = {};
//     links.forEach((type) => {
//       gtmLinks[type] = buildGTMListUrl(type, data.accountId, data.containerId, data.workspaceId);
//     });
//     return {
//       id,
//       title,
//       description,
//       severity,
//       passed: outcome.passed,
//       ...(outcome.tags ? { affectedTags: mapTags(outcome.tags, data) } : {}),
//       ...(outcome.triggers ? { affectedTriggers: mapTriggers(outcome.triggers, data) } : {}),
//       ...(outcome.variables ? { affectedVariables: mapVariables(outcome.variables, data) } : {}),
//       recommendation: outcome.passed ? "" : outcome.recommendation ?? "",
//       gtmLinks,
//     } as HealthCheckResult;
//   },
// });

// // =====================================================
// // HEALTHCHECK RULES
// // =====================================================

// export const healthCheckRules = [
//   // ---------------------- HIGH RISK ----------------------

//   defineRule("HC_HR_001", "Multiple GA4 Config Tags Found", "Only one primary GA4 configuration tag should exist.", "HIGH", ["tags"], (data) => {
//     const configs = data.tags.filter(isGA4ConfigTag);
//     const passed = configs.length <= 1;
//     return {
//       passed,
//       tags: passed ? [] : configs,
//       recommendation: `Found ${configs.length} GA4 configuration tags. Keep one primary Google tag configuration.`,
//     };
//   }),

//   defineRule("HC_HR_002", "Google Ads Tag Without Conversion Linker", "Google Ads tags detected but Conversion Linker tag is missing.", "HIGH", ["tags"], (data) => {
//     const adsTags = data.tags.filter(isGoogleAdsTag);
//     const passed = adsTags.length === 0 || data.tags.some(isConversionLinkerTag);
//     return {
//       passed,
//       tags: passed ? [] : adsTags,
//       recommendation: `Found ${adsTags.length} Google Ads tags without a Conversion Linker. Add a Conversion Linker tag for proper attribution.`,
//     };
//   }),

//   defineRule("HC_HR_003", "Purchase Trigger Firing Multiple Same Platform Tags", "A purchase trigger should not fire multiple GA4 purchase tags for the same conversion event.", "HIGH", ["tags", "triggers"], (data) => {
//     const triggerMap = new Map<string, GTMItem[]>();
//     data.tags.filter(isPurchaseTag).forEach((tag) =>
//       getFiringTriggerIds(tag).forEach((triggerId) => {
//         const group = triggerMap.get(triggerId) || [];
//         group.push(tag);
//         triggerMap.set(triggerId, group);
//       })
//     );
//     const duplicateGroups = Array.from(triggerMap.values()).filter(
//       (tags) => tags.filter((tag) => isGA4EventTag(tag) && getParamValue(tag, "eventName").trim().toLowerCase() === "purchase").length > 1
//     );
//     return {
//       passed: duplicateGroups.length === 0,
//       tags: Array.from(new Set(duplicateGroups.flat())),
//       recommendation: "Review purchase tags sharing the same trigger and consolidate duplicate purchase tracking.",
//     };
//   }),

//   defineRule("HC_HR_004", "Purchase Tag Has Multiple Triggers", "Purchase tags should avoid unnecessary multiple firing triggers.", "HIGH", ["tags"], (data) => {
//     const invalid = data.tags.filter((tag) => isPurchaseTag(tag) && getFiringTriggerIds(tag).length > 1);
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Review purchase trigger logic and use one controlled purchase trigger where possible." };
//   }),

//   defineRule("HC_HR_005", "Custom HTML Missing Try Catch", "Custom HTML tags should contain safe error handling where the script performs operations that may fail.", "HIGH", ["tags"], (data) => {
//     const invalid = data.tags.filter((tag) => {
//       if (!isCustomHTMLTag(tag)) return false;
//       const html = getParamValue(tag, "html");
//       return Boolean(html.trim()) && !/try\s*\{/i.test(html);
//     });
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Review Custom HTML scripts and add appropriate try-catch handling where runtime failures are possible." };
//   }),

//   defineRule("HC_HR_006", "GA4 Event Without GA4 Configuration", "GA4 Event tags should have a valid GA4 Google tag configuration available.", "HIGH", ["tags"], (data) => {
//     const invalid = data.tags.filter(isGA4ConfigTag).length === 0 ? data.tags.filter(isGA4EventTag) : [];
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Create a valid GA4 Google tag configuration before firing GA4 Event tags." };
//   }),

//   defineRule("HC_HR_007", "Missing Trigger Dependency", "Tags reference trigger IDs that do not exist in the workspace.", "HIGH", ["tags", "triggers"], (data) => {
//     const triggerIds = new Set(data.triggers.map(getTriggerId).filter(Boolean));
//     const invalid = data.tags.filter((tag) =>
//       [...getFiringTriggerIds(tag), ...getBlockingTriggerIds(tag)].some((id) => !triggerIds.has(id) && !isBuiltInTriggerId(id))
//     );
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Create the missing trigger or remove the broken trigger reference." };
//   }),

//   defineRule("HC_HR_008", "Missing Variable Dependency", "Tags or triggers reference variables that do not exist.", "HIGH", ["tags", "triggers", "variables"], (data) => {
//     const missing = getMissingVariableReferences(data);
//     const tags = data.tags.filter((tag) => objectContainsMissingVariable(tag, missing));
//     const triggers = data.triggers.filter((trigger) => objectContainsMissingVariable(trigger, missing));
//     return {
//       passed: tags.length === 0 && triggers.length === 0,
//       tags,
//       triggers,
//       recommendation: `Create or correct the missing variable references: ${Array.from(missing).join(", ")}.`,
//     };
//   }),

//   defineRule("HC_HR_009", "Legacy Universal Analytics Tag Found", "Universal Analytics tags are deprecated and should be removed or migrated.", "HIGH", ["tags"], (data) => {
//     const invalid = data.tags.filter((tag) => {
//       const type = getType(tag);
//       return type === "ua" || type === "analytics" || type.includes("universal") || getName(tag).toLowerCase().includes("universal analytics");
//     });
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Remove legacy Universal Analytics tags and migrate tracking to GA4." };
//   }),

//   // ---------------------- MEDIUM RISK ----------------------

//   defineRule("HC_MR_001", "Purchase Event Missing Ecommerce Parameters", "Purchase tags should contain transaction_id, value, currency and items.", "MEDIUM", ["tags"], (data) => {
//     const invalid = data.tags.filter((tag) => isGA4EventTag(tag) && isPurchaseTag(tag) && getMissingPurchaseParameters(tag).length > 0);
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Add transaction_id, value, currency and items to purchase events (or enable Send Ecommerce data)." };
//   }),

//   defineRule("HC_MR_002", "GA4 Config Not Firing on All Pages", "The primary GA4 Google tag should normally fire on All Pages or Initialization.", "MEDIUM", ["tags"], (data) => {
//     const invalid = data.tags.filter(isGA4ConfigTag).filter((tag) => !firesOnAllPagesOrInitialization(tag, data));
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Fire the primary GA4 Google tag on All Pages or Initialization, depending on your implementation." };
//   }),

//   defineRule("HC_MR_003", "Large Number of Custom JS Variables", "More than 25 Custom JavaScript variables were detected.", "MEDIUM", ["variables"], (data) => {
//     const variables = data.variables.filter(isCustomJavaScriptVariable);
//     const passed = variables.length <= 25;
//     return {
//       passed,
//       variables: passed ? [] : variables,
//       recommendation: `Found ${variables.length} Custom JavaScript variables. Reduce and consolidate JavaScript usage where possible.`,
//     };
//   }),

//   defineRule("HC_MR_004", "Trigger Attached to Multiple Same Platform Tags", "A single trigger should not fire multiple GA4 tags that produce the same event.", "MEDIUM", ["triggers"], (data) => {
//     const triggerMap = new Map<string, GTMItem[]>();
//     data.tags.forEach((tag) =>
//       getFiringTriggerIds(tag).forEach((triggerId) => {
//         const group = triggerMap.get(triggerId) || [];
//         group.push(tag);
//         triggerMap.set(triggerId, group);
//       })
//     );
//     const invalidIds = Array.from(triggerMap.entries())
//       .filter(([, tags]) => {
//         const ga4Events = tags.filter(isGA4EventTag);
//         const eventNames = new Set(ga4Events.map((tag) => getParamValue(tag, "eventName").trim().toLowerCase()).filter(Boolean));
//         return eventNames.size > 0 && eventNames.size < ga4Events.length;
//       })
//       .map(([id]) => id);
//     const triggers = invalidIds.map((id) => getTriggerById(data, id)).filter((t): t is GTMItem => Boolean(t));
//     return {
//       passed: invalidIds.length === 0,
//       triggers,
//       recommendation: "Review triggers that fire duplicate GA4 events and differentiate or consolidate their firing conditions.",
//     };
//   }),

//   defineRule("HC_MR_005", "GA4 Event Name Missing", "GA4 Event tags should define a valid event name.", "MEDIUM", ["tags"], (data) => {
//     const invalid = data.tags.filter((tag) => isGA4EventTag(tag) && !getParamValue(tag, "eventName").trim());
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Add a valid eventName parameter to every GA4 Event tag." };
//   }),

//   defineRule("HC_MR_006", "Duplicate GA4 Event Names", "Multiple GA4 Event tags use the same event name.", "MEDIUM", ["tags"], (data) => {
//     const groups = new Map<string, GTMItem[]>();
//     data.tags.filter(isGA4EventTag).forEach((tag) => {
//       const eventName = getParamValue(tag, "eventName").trim();
//       if (!eventName) return;
//       const group = groups.get(eventName) || [];
//       group.push(tag);
//       groups.set(eventName, group);
//     });
//     const duplicates = Array.from(groups.values()).filter((g) => g.length > 1).flat();
//     return {
//       passed: duplicates.length === 0,
//       tags: duplicates,
//       recommendation: "Review duplicate GA4 event tags and consolidate them or differentiate their firing conditions.",
//     };
//   }),

//   defineRule("HC_MR_007", "Analytics Tags Missing Consent Settings", "Analytics tags should be reviewed for appropriate consent behavior.", "MEDIUM", ["tags"], (data) => {
//     const invalid = data.tags.filter(isAnalyticsTag).filter((tag) => !isConsentRelatedTag(tag) && !hasConfiguredConsentSettings(tag));
//     return {
//       passed: invalid.length === 0,
//       tags: invalid,
//       recommendation: "Review consent behavior for analytics tags and configure additional consent requirements where required by your implementation.",
//     };
//   }),

//   defineRule("HC_MR_008", "Marketing Tags Missing Consent Settings", "Marketing and advertising tags should respect user consent.", "MEDIUM", ["tags"], (data) => {
//     const invalid = data.tags.filter(isMarketingTag).filter((tag) => !isConsentRelatedTag(tag) && !hasConfiguredConsentSettings(tag));
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Configure appropriate consent requirements for marketing and advertising tags." };
//   }),

//   defineRule("HC_MR_009", "Consent Initialization Not Detected", "Consent configuration should be initialized before other tracking tags.", "MEDIUM", ["tags"], (data) => {
//     const consentTags = data.tags.filter(isConsentRelatedTag);
//     const passed = consentTags.length === 0 || consentTags.some((tag) => hasConsentInitializationTrigger(tag, data));
//     return {
//       passed,
//       tags: passed ? [] : consentTags,
//       recommendation: "Configure consent defaults or consent-management logic on the Consent Initialization trigger.",
//     };
//   }),

//   defineRule("HC_MR_010", "Broad Regex Trigger Detected", "Overly broad regular expressions can cause unintended tag firing.", "MEDIUM", ["triggers"], (data) => {
//     const invalid = data.triggers.filter((trigger) =>
//       getTriggerConditions(trigger).some(
//         (condition) =>
//           getString(condition, "type").toLowerCase().includes("regex") && conditionValues(condition).some(isBroadRegex)
//       )
//     );
//     return {
//       passed: invalid.length === 0,
//       triggers: invalid,
//       recommendation: "Review broad regex conditions and replace .* or similarly unrestricted patterns with narrower matching rules.",
//     };
//   }),

//   defineRule("HC_MR_011", "Custom Event Trigger Missing Event Name", "Custom Event triggers should define the event they listen for.", "MEDIUM", ["triggers"], (data) => {
//     const invalid = data.triggers.filter((trigger) => {
//       if (getType(trigger) !== "customevent") return false;
//       // The event name is stored in customEventFilter -> parameter arg1.
//       const hasName = getArray(trigger, "customEventFilter")
//         .filter(isItem)
//         .some((condition) => getParameters(condition).some((p) => getString(p, "key") === "arg1" && getString(p, "value").trim()));
//       return !hasName && !getParamValue(trigger, "eventName").trim();
//     });
//     return { passed: invalid.length === 0, triggers: invalid, recommendation: "Define the custom event name for each Custom Event trigger." };
//   }),

//   defineRule("HC_MR_012", "Hardcoded Measurement ID Detected", "Repeated hardcoded GA4 measurement IDs should be centralized where reuse is beneficial.", "MEDIUM", ["tags"], (data) => {
//     const pattern = /^G-[A-Z0-9]{6,}$/i;
//     const invalid = data.tags.filter((tag) => {
//       if (!isGA4ConfigTag(tag)) return false;
//       const id = getMeasurementId(tag);
//       return pattern.test(id) && !id.includes("{{");
//     });
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Consider storing reusable GA4 measurement IDs in a GTM variable." };
//   }),

//   defineRule("HC_MR_013", "Suspicious Custom HTML Detected", "Custom HTML contains potentially unsafe or unnecessary JavaScript patterns.", "MEDIUM", ["tags"], (data) => {
//     const patterns = [/\beval\s*\(/i, /\bnew\s+Function\s*\(/i, /document\.write\s*\(/i, /javascript\s*:/i];
//     const invalid = data.tags.filter((tag) => isCustomHTMLTag(tag) && patterns.some((p) => p.test(getParamValue(tag, "html"))));
//     return {
//       passed: invalid.length === 0,
//       tags: invalid,
//       recommendation: "Review Custom HTML for unsafe or unnecessary JavaScript patterns and replace them with safer implementations where possible.",
//     };
//   }),

//   defineRule("HC_MR_014", "Large Custom HTML Tag", "Very large Custom HTML tags can reduce maintainability and performance.", "MEDIUM", ["tags"], (data) => {
//     const invalid = data.tags.filter((tag) => isCustomHTMLTag(tag) && getParamValue(tag, "html").length > 10000);
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Move large custom scripts to a Custom Template or external implementation where appropriate." };
//   }),

//   // ---------------------- LOW RISK ----------------------

//   defineRule("HC_LR_001", "Unused Tags Found", "Tags without firing triggers should be reviewed.", "LOW", ["tags"], (data) => {
//     const sequenced = getSequencedTagNames(data);
//     const invalid = data.tags.filter(
//       (tag) => getFiringTriggerIds(tag).length === 0 && !isPaused(tag) && !sequenced.has(getName(tag).toLowerCase())
//     );
//     return { passed: invalid.length === 0, tags: invalid, recommendation: `Found ${invalid.length} tags without firing triggers.` };
//   }),

//   defineRule("HC_LR_002", "Paused Tags Found", "Paused tags should be reviewed before publishing.", "LOW", ["tags"], (data) => {
//     const invalid = data.tags.filter(isPaused);
//     return { passed: invalid.length === 0, tags: invalid, recommendation: `Found ${invalid.length} paused tags.` };
//   }),

//   defineRule("HC_LR_003", "Unused Variables Found", "Variables not used inside tags, triggers or other variables should be reviewed.", "LOW", ["variables"], (data) => {
//     const references = new Set<string>();
//     [...data.tags, ...data.triggers].forEach((item) =>
//       extractReferencesFromObject(item).forEach((r) => references.add(r.toLowerCase()))
//     );
//     // Variables can also be used by other variables (lookup tables, JS macros, etc.).
//     data.variables.forEach((variable) => {
//       const self = getName(variable).toLowerCase();
//       extractReferencesFromObject(variable).forEach((r) => {
//         if (r.toLowerCase() !== self) references.add(r.toLowerCase());
//       });
//     });
//     const invalid = data.variables.filter((variable) => {
//       const name = getName(variable);
//       return Boolean(name) && !references.has(name.toLowerCase());
//     });
//     return { passed: invalid.length === 0, variables: invalid, recommendation: `Found ${invalid.length} unused variables.` };
//   }),

//   defineRule("HC_LR_004", "Large Number of Tags", "Large containers require optimization and cleanup.", "LOW", ["tags"], (data) => ({
//     passed: data.tags.length < 300,
//     recommendation: `Container contains ${data.tags.length} tags. Review and optimize tag structure.`,
//   })),

//   defineRule("HC_LR_005", "Large Number of Triggers", "Large trigger setups require optimization and cleanup.", "LOW", ["triggers"], (data) => ({
//     passed: data.triggers.length < 200,
//     recommendation: `Container contains ${data.triggers.length} triggers. Review and optimize trigger structure.`,
//   })),

//   defineRule("HC_LR_006", "Unused Triggers Found", "Triggers that are not referenced by any tag should be reviewed.", "LOW", ["triggers"], (data) => {
//     const used = new Set<string>();
//     data.tags.forEach((tag) => {
//       getFiringTriggerIds(tag).forEach((id) => used.add(id));
//       getBlockingTriggerIds(tag).forEach((id) => used.add(id));
//     });
//     // Trigger groups reference other triggers by ID inside their parameters.
//     data.triggers.filter((t) => getType(t).includes("group")).forEach((group) =>
//       collectStrings(group["parameter"]).forEach((value) => {
//         if (/^\d+$/.test(value)) used.add(value);
//       })
//     );
//     const invalid = data.triggers.filter((trigger) => {
//       const id = getTriggerId(trigger);
//       return Boolean(id) && !used.has(id);
//     });
//     return { passed: invalid.length === 0, triggers: invalid, recommendation: `Found ${invalid.length} unused triggers. Review and remove triggers that are no longer required.` };
//   }),

//   defineRule("HC_LR_007", "Paused Triggers Found", "Paused triggers should be reviewed before publishing.", "LOW", ["triggers"], (data) => {
//     const invalid = data.triggers.filter(isPaused);
//     return { passed: invalid.length === 0, triggers: invalid, recommendation: `Found ${invalid.length} paused triggers.` };
//   }),

//   defineRule("HC_LR_008", "Test or Debug Tags Found", "Tags with test, debug, temporary or development naming should be reviewed.", "LOW", ["tags"], (data) => {
//     const pattern = /\b(test|testing|debug|temporary|temp|dev)\b/i;
//     const invalid = data.tags.filter((tag) => pattern.test(getName(tag)));
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Review test/debug tags and remove them before production publishing." };
//   }),

//   defineRule("HC_LR_009", "Generic Tag Names Found", "Generic names make GTM containers difficult to maintain.", "LOW", ["tags"], (data) => {
//     const generic = new Set(["tag", "tag 1", "tag 2", "new tag", "html", "test tag", "copy"]);
//     const invalid = data.tags.filter((tag) => generic.has(getName(tag).toLowerCase()));
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Rename generic tags using descriptive names that explain their purpose." };
//   }),

//   defineRule("HC_LR_010", "Duplicate Tag, Trigger and Variable Names", "Duplicate asset names can make containers difficult to maintain.", "LOW", ["tags", "triggers", "variables"], (data) => {
//     const tags = findDuplicateGroups(data.tags).flat();
//     const triggers = findDuplicateGroups(data.triggers).flat();
//     const variables = findDuplicateGroups(data.variables).flat();
//     return {
//       passed: tags.length === 0 && triggers.length === 0 && variables.length === 0,
//       tags,
//       triggers,
//       variables,
//       recommendation: "Rename duplicate assets using a consistent naming convention.",
//     };
//   }),

//   defineRule("HC_LR_011", "Recommended GA4 Events Missing", "Common ecommerce GA4 events should be reviewed when ecommerce tracking is implemented.", "LOW", ["tags"], (data) => {
//     const eventNames = new Set(data.tags.filter(isGA4EventTag).map((tag) => getParamValue(tag, "eventName").trim().toLowerCase()).filter(Boolean));
//     const hasEcommerce = ["purchase", "add_to_cart", "begin_checkout", "view_item"].some((e) => eventNames.has(e));
//     if (!hasEcommerce) return { passed: true };
//     const missing = ["view_item", "add_to_cart", "begin_checkout", "purchase"].filter((e) => !eventNames.has(e));
//     return { passed: missing.length === 0, recommendation: `Recommended GA4 ecommerce events not detected: ${missing.join(", ")}.` };
//   }),

//   defineRule("HC_LR_012", "Large Number of Variables", "A very large variable collection may indicate container clutter.", "LOW", ["variables"], (data) => ({
//     passed: data.variables.length < 300,
//     recommendation: `Container contains ${data.variables.length} variables. Review unused and duplicated variables.`,
//   })),

//   defineRule("HC_LR_013", "Inconsistent GA4 Event Naming", "GA4 event names should follow consistent lowercase snake_case naming.", "LOW", ["tags"], (data) => {
//     const invalid = data.tags.filter((tag) => {
//       if (!isGA4EventTag(tag)) return false;
//       const eventName = getParamValue(tag, "eventName").trim();
//       return Boolean(eventName) && !/^[a-z][a-z0-9_]*$/.test(eventName);
//     });
//     return { passed: invalid.length === 0, tags: invalid, recommendation: "Use lowercase GA4 event names with letters, numbers and underscores." };
//   }),
// ];

// export default healthCheckRules; 



import { GTMHealthData, HealthCheckResult, AffectedItem } from "./types";

// =====================================================
// TYPES
// =====================================================

type GTMItem = Record<string, unknown>;
type AssetType = "tags" | "triggers" | "variables";
type Severity = "HIGH" | "MEDIUM" | "LOW";

// =====================================================
// SETTINGS (edit these to match how your team works)
// =====================================================

const DAY_MS = 24 * 60 * 60 * 1000;

/** Paused tags untouched for this many days are treated as safe-to-review deletions. */
const STALE_PAUSED_DAYS = 60;

/** Active Custom HTML tags untouched for this many days should be re-confirmed with the client. */
const STALE_ACTIVE_HTML_DAYS = 365;

/** Inline scripts at least this long (in characters) that use no GTM variables are static code that belongs in a file. */
const STATIC_SCRIPT_MIN_LENGTH = 1500;

/** Lookup Tables longer than this many rows are flagged. Google only says "excessively long"; this number is our choice. */
const LOOKUP_TABLE_MAX_ROWS = 50;

/**
 * Items whose name matches one of these patterns are never offered for deletion by the cleanup rules.
 * Use it for items a client has said "Not deleting". Do not add the g flag to a pattern.
 * Example: [/^Conversion Linker$/i, /^Paywall Shown$/i]
 */
const PROTECTED_NAME_PATTERNS: RegExp[] = [];

/** Rules that suggest deleting something. Protected items are removed from their results. */
const DELETION_RULE_IDS = new Set<string>([
  "HC_LR_001", "HC_LR_002", "HC_LR_003", "HC_LR_006", "HC_LR_007",
  "HC_LR_018", "HC_LR_019", "HC_LR_020", "HC_LR_021", "HC_LR_022", "HC_LR_023",
  "HC_LR_024", "HC_LR_025", "HC_LR_027", "HC_LR_029", "HC_LR_033",
]);

// =====================================================
// BASIC HELPERS
// =====================================================

const getString = (obj: GTMItem, key: string): string => {
  const value = obj[key];
  return typeof value === "string" ? value : "";
};

const getArray = (obj: GTMItem, key: string): unknown[] => {
  const value = obj[key];
  return Array.isArray(value) ? value : [];
};

const getObject = (obj: GTMItem, key: string): GTMItem | null => {
  const value = obj[key];
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as GTMItem) : null;
};

/** GTM normally returns paused as a boolean, but tolerate "true" strings too. */
const isPaused = (item: GTMItem): boolean => item.paused === true || item.paused === "true";

const isItem = (v: unknown): v is GTMItem => typeof v === "object" && v !== null && !Array.isArray(v);

const getType = (obj: GTMItem): string => getString(obj, "type").trim().toLowerCase();
const getName = (obj: GTMItem): string => getString(obj, "name").trim();
const getTagId = (tag: GTMItem): string => getString(tag, "tagId");
const getTriggerId = (trigger: GTMItem): string => getString(trigger, "triggerId");
const getVariableId = (variable: GTMItem): string => getString(variable, "variableId");

/** Paused tags never fire, so most "this tag misbehaves" rules should ignore them. */
const activeTags = (data: GTMHealthData): GTMItem[] => data.tags.filter((tag) => !isPaused(tag));

// =====================================================
// PARAMETER HELPERS
// =====================================================

const getParameters = (obj: GTMItem): GTMItem[] => getArray(obj, "parameter").filter(isItem);
const getParameter = (obj: GTMItem, key: string): GTMItem | undefined =>
  getParameters(obj).find((parameter) => getString(parameter, "key") === key);
const getParamValue = (obj: GTMItem, key: string): string => {
  const parameter = getParameter(obj, key);
  return parameter ? getString(parameter, "value") : "";
};

/** Every string found anywhere in a value (keys, values, nested lists/maps). */
const collectStrings = (value: unknown, out: Set<string> = new Set<string>()): Set<string> => {
  if (typeof value === "string") out.add(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === "object") Object.values(value as Record<string, unknown>).forEach((v) => collectStrings(v, out));
  return out;
};

// =====================================================
// ID HELPERS
// =====================================================

const getFiringTriggerIds = (tag: GTMItem): string[] =>
  getArray(tag, "firingTriggerId").filter((id): id is string => typeof id === "string" && Boolean(id.trim()));

const getBlockingTriggerIds = (tag: GTMItem): string[] =>
  getArray(tag, "blockingTriggerId").filter((id): id is string => typeof id === "string" && Boolean(id.trim()));

// =====================================================
// GTM URL HELPERS
// =====================================================

const gtmBase = (accountId: string, containerId: string, workspaceId: string) =>
  `https://tagmanager.google.com/#/container/accounts/${accountId}/containers/${containerId}/workspaces/${workspaceId}`;

const buildGTMListUrl = (type: AssetType, accountId: string, containerId: string, workspaceId: string): string =>
  `${gtmBase(accountId, containerId, workspaceId)}/${type}`;

// Same format as the "tagManagerUrl" Google's API returns: .../tags/12?apiLink=tag
const buildGTMEditUrl = (type: AssetType, accountId: string, containerId: string, workspaceId: string, id: string): string =>
  `${gtmBase(accountId, containerId, workspaceId)}/${type}/${id}?apiLink=${type.slice(0, -1)}`;

// =====================================================
// AFFECTED ITEM HELPERS
// =====================================================

const getAssetId = (item: GTMItem): string => getTagId(item) || getTriggerId(item) || getVariableId(item);

const mapToAffectedItem = (item: GTMItem, type: AssetType, data: GTMHealthData): AffectedItem => {
  const id = getAssetId(item);
  // When GTM's API already gave us the exact link for this item, keep it.
  const apiUrl = getString(item, "tagManagerUrl");
  return {
    name: getName(item) || "Unnamed",
    id,
    editUrl: apiUrl || (id ? buildGTMEditUrl(type, data.accountId, data.containerId, data.workspaceId, id) : undefined),
    ...(apiUrl ? { tagManagerUrl: apiUrl } : {}),
  } as AffectedItem;
};

const mapTags = (tags: GTMItem[], data: GTMHealthData): AffectedItem[] => tags.map((t) => mapToAffectedItem(t, "tags", data));
const mapTriggers = (triggers: GTMItem[], data: GTMHealthData): AffectedItem[] => triggers.map((t) => mapToAffectedItem(t, "triggers", data));
const mapVariables = (variables: GTMItem[], data: GTMHealthData): AffectedItem[] => variables.map((v) => mapToAffectedItem(v, "variables", data));

// =====================================================
// BUILT-IN GTM TRIGGERS
// =====================================================

// All Pages, Initialization - All Pages, Consent Initialization - All Pages.
// Validate these IDs against a real container if you ever see false "missing trigger" results.
const BUILT_IN_TRIGGER_IDS = new Set<string>(["2147479553", "2147479572", "2147479573"]);
const BUILT_IN_ALL_PAGES_LIKE_TRIGGER_IDS = new Set<string>(["2147479553", "2147479572"]);
const CONSENT_INITIALIZATION_TRIGGER_ID = "2147479573";

const isBuiltInTriggerId = (id: string): boolean => BUILT_IN_TRIGGER_IDS.has(id);
const isBuiltInAllPagesTriggerId = (id: string): boolean => BUILT_IN_ALL_PAGES_LIKE_TRIGGER_IDS.has(id);

// =====================================================
// TRIGGER HELPERS
// =====================================================

const getTriggerById = (data: GTMHealthData, triggerId: string): GTMItem | undefined =>
  data.triggers.find((trigger) => getTriggerId(trigger) === triggerId);

const getTriggerNamesForTag = (tag: GTMItem, data: GTMHealthData): string[] =>
  getFiringTriggerIds(tag)
    .map((id) => getTriggerById(data, id))
    .filter((trigger): trigger is GTMItem => Boolean(trigger))
    .map((trigger) => getName(trigger).toLowerCase());

const triggerNameLooksLikeAllPages = (name: string): boolean => {
  const n = name.trim().toLowerCase();
  return n === "all pages" || n.includes("all pages") || n.includes("initialization");
};

const firesOnAllPagesOrInitialization = (tag: GTMItem, data: GTMHealthData): boolean => {
  if (getFiringTriggerIds(tag).some(isBuiltInAllPagesTriggerId)) return true;
  return getTriggerNamesForTag(tag, data).some(triggerNameLooksLikeAllPages);
};

// =====================================================
// CLASSIFICATION HELPERS
// =====================================================

const NON_GA4_GOOGTAG_PREFIXES = ["aw-", "dc-", "gtag-", "gtm-", "ua-"];

const isGA4ConfigTag = (tag: GTMItem): boolean => {
  const type = getType(tag);
  if (type === "gaawc") return true;
  if (type === "googtag") {
    const tagId = getParamValue(tag, "tagId").trim().toLowerCase();
    return Boolean(tagId) && !NON_GA4_GOOGTAG_PREFIXES.some((prefix) => tagId.startsWith(prefix));
  }
  return false;
};

const isGA4EventTag = (tag: GTMItem): boolean => getType(tag) === "gaawe";

const isGoogleAdsTag = (tag: GTMItem): boolean => {
  const type = getType(tag);
  if (type === "awct" || type === "sp") return true;
  if (type !== "googtag") return false;
  return getParamValue(tag, "tagId").trim().toLowerCase().startsWith("aw-");
};

const isConversionLinkerTag = (tag: GTMItem): boolean => getType(tag) === "gclidw";

const isPurchaseTag = (tag: GTMItem): boolean => {
  const name = getName(tag).toLowerCase();
  const eventName = getParamValue(tag, "eventName").trim().toLowerCase();
  return name.includes("purchase") || eventName === "purchase";
};

const isAnalyticsTag = (tag: GTMItem): boolean => isGA4ConfigTag(tag) || isGA4EventTag(tag);

const MARKETING_TYPES = ["fls", "flc", "baut", "floodlight", "marketing", "adwords", "adroll", "facebook", "linkedin", "twitter", "pinterest", "tiktok"];
const MARKETING_NAME_HINTS = ["meta pixel", "facebook", "linkedin", "tiktok", "pinterest", "twitter", "bing", "floodlight"];

const isMarketingTag = (tag: GTMItem): boolean => {
  const type = getType(tag);
  const name = getName(tag).toLowerCase();
  return (
    isGoogleAdsTag(tag) ||
    MARKETING_TYPES.some((t) => type === t || (t.length > 3 && type.includes(t))) ||
    (type === "html" && MARKETING_NAME_HINTS.some((hint) => name.includes(hint)))
  );
};

const isCustomHTMLTag = (tag: GTMItem): boolean => getType(tag) === "html";
const isCustomJavaScriptVariable = (variable: GTMItem): boolean => getType(variable) === "jsm";

/** GA4 config measurement ID can live in "tagId", "measurementId" or "measurementIdOverride". */
const getMeasurementId = (tag: GTMItem): string =>
  (getParamValue(tag, "tagId") || getParamValue(tag, "measurementId") || getParamValue(tag, "measurementIdOverride")).trim();

// =====================================================
// CUSTOM HTML HELPERS
// =====================================================

const getHtml = (tag: GTMItem): string => getParamValue(tag, "html");

/**
 * Bodies of inline <script> blocks that actually run code.
 * Skips <script src="..."> loaders and data blocks such as application/ld+json.
 */
const getInlineScripts = (html: string): string[] => {
  const scripts: string[] = [];
  const regex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const attributes = match[1] || "";
    const body = (match[2] || "").trim();
    if (!body) continue;
    if (/\bsrc\s*=/i.test(attributes)) continue;
    const typeMatch = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attributes);
    const type = typeMatch ? typeMatch[1].toLowerCase() : "";
    if (type && !["text/javascript", "application/javascript", "module"].includes(type)) continue;
    scripts.push(body);
  }
  return scripts;
};

// =====================================================
// VARIABLE REFERENCE HELPERS
// =====================================================

const extractVariableReferences = (value: unknown): string[] => {
  if (typeof value !== "string") return [];
  const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const references: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(value)) !== null) {
    const name = match[1].trim();
    if (name) references.push(name);
  }
  return references;
};

const extractReferencesFromObject = (value: unknown): string[] => {
  const references: string[] = [];
  const visit = (current: unknown): void => {
    if (typeof current === "string") references.push(...extractVariableReferences(current));
    else if (Array.isArray(current)) current.forEach(visit);
    else if (typeof current === "object" && current !== null) Object.values(current as Record<string, unknown>).forEach(visit);
  };
  visit(value);
  return references;
};

// =====================================================
// BUILT-IN VARIABLE NAMES
// =====================================================

const BUILT_IN_VARIABLE_NAMES = new Set(
  [
    "_event", "Event", "Page Hostname", "Page Path", "Page URL", "Referrer",
    "Click Classes", "Click Element", "Click ID", "Click Target", "Click Text", "Click URL",
    "Form Classes", "Form Element", "Form ID", "Form Target", "Form Text", "Form URL",
    "History Source", "History New URL Fragment", "History New State", "History Old URL Fragment", "History Old State",
    "Random Number", "Container ID", "Container Version", "Debug Mode", "Environment Name", "HTML ID",
    "Error Message", "Error URL", "Error Line",
    "Video Current Time", "Video Duration", "Video Percent", "Video Provider", "Video Status", "Video Title", "Video URL", "Video Visible",
    "Scroll Depth Threshold", "Scroll Depth Units", "Scroll Direction",
    "Percent Visible", "On-Screen Duration",
  ].map((name) => name.toLowerCase())
);

const isBuiltInVariableName = (name: string): boolean => BUILT_IN_VARIABLE_NAMES.has(name.trim().toLowerCase());

// =====================================================
// USAGE HELPERS
// =====================================================

const getAllVariableReferences = (data: GTMHealthData): Set<string> => {
  const references = new Set<string>();
  [...data.tags, ...data.triggers, ...data.variables].forEach((item) =>
    extractReferencesFromObject(item).forEach((reference) => references.add(reference))
  );
  return references;
};

const getMissingVariableReferences = (data: GTMHealthData): Set<string> => {
  const defined = new Set(data.variables.map(getName).filter(Boolean).map((n) => n.toLowerCase()));
  const missing = new Set<string>();
  getAllVariableReferences(data).forEach((reference) => {
    if (isBuiltInVariableName(reference)) return;
    if (!defined.has(reference.toLowerCase())) missing.add(reference);
  });
  return missing;
};

const objectContainsMissingVariable = (item: GTMItem, missing: Set<string>): boolean => {
  const lower = new Set(Array.from(missing).map((m) => m.toLowerCase()));
  return extractReferencesFromObject(item).some((reference) => lower.has(reference.toLowerCase()));
};

/** Names of tags that are used as setup/teardown tags (they legitimately have no trigger). */
const getSequencedTagNames = (data: GTMHealthData): Set<string> => {
  const names = new Set<string>();
  data.tags.forEach((tag) => {
    ["setupTag", "teardownTag"].forEach((key) =>
      getArray(tag, key).forEach((entry) => {
        if (isItem(entry)) {
          const n = getString(entry, "tagName").trim().toLowerCase();
          if (n) names.add(n);
        }
      })
    );
  });
  return names;
};

// =====================================================
// CONSENT HELPERS
// =====================================================

/** "notSet" means nothing is configured, so it must NOT count as configured. */
const hasConfiguredConsentSettings = (tag: GTMItem): boolean => {
  const settings = getObject(tag, "consentSettings");
  if (!settings) return false;
  const status = getString(settings, "consentStatus").trim().toLowerCase().replace(/[_\s]/g, "");
  return Boolean(status) && status !== "notset";
};

const CONSENT_TOOL_PATTERN =
  /consent|cookiebot|onetrust|usercentrics|cookieyes|iubenda|osano|termly|didomi|quantcast|trustarc|complianz|\bcmp\b/i;

const isConsentRelatedTag = (tag: GTMItem): boolean =>
  getType(tag).includes("consent") || CONSENT_TOOL_PATTERN.test(getName(tag));

/** Google's own tags read Consent Mode by themselves, so they do not need per-tag consent settings. */
const GOOGLE_NATIVE_CONSENT_TYPES = new Set(["gaawc", "gaawe", "googtag", "awct", "sp", "gclidw", "flc", "fls"]);

const hasConsentInitializationTrigger = (tag: GTMItem, data: GTMHealthData): boolean => {
  if (getFiringTriggerIds(tag).includes(CONSENT_INITIALIZATION_TRIGGER_ID)) return true;
  return getTriggerNamesForTag(tag, data).some((name) => name.includes("consent initialization"));
};

// =====================================================
// REGEX / TRIGGER FILTER HELPERS
// =====================================================

const isBroadRegex = (value: string): boolean => {
  const n = value.trim().replace(/^\/|\/$/g, "").toLowerCase();
  return n === ".*" || n === "^.*$" || n === ".+" || n === "^.+$";
};

/** Trigger conditions are stored in filter / customEventFilter / autoEventFilter, each with parameter[] (arg0, arg1). */
const getTriggerConditions = (trigger: GTMItem): GTMItem[] =>
  ["filter", "customEventFilter", "autoEventFilter"].flatMap((key) => getArray(trigger, key).filter(isItem));

const conditionValues = (condition: GTMItem): string[] =>
  getParameters(condition).map((p) => getString(p, "value")).filter(Boolean);

/** IDs of every trigger that at least one active tag fires on. */
const getUsedTriggerIds = (data: GTMHealthData): Set<string> => {
  const used = new Set<string>();
  activeTags(data).forEach((tag) => getFiringTriggerIds(tag).forEach((id) => used.add(id)));
  return used;
};

// =====================================================
// NAME HELPERS
// =====================================================

const findDuplicateGroups = (items: GTMItem[]): GTMItem[][] => {
  const groups = new Map<string, GTMItem[]>();
  items.forEach((item) => {
    const name = getName(item);
    if (!name) return;
    const existing = groups.get(name) || [];
    existing.push(item);
    groups.set(name, existing);
  });
  return Array.from(groups.values()).filter((group) => group.length > 1);
};

// =====================================================
// GA4 EVENT NAME HELPERS
// =====================================================

// Reserved by GA4. Confirm against Google's current "reserved event names" list when updating.
const RESERVED_GA4_EVENTS = new Set([
  "ad_activeview", "ad_click", "ad_exposure", "ad_impression", "ad_query", "adunit_exposure",
  "app_clear_data", "app_install", "app_remove", "app_update", "error", "first_open", "first_visit",
  "in_app_purchase", "notification_dismiss", "notification_foreground", "notification_open",
  "notification_receive", "os_update", "screen_view", "session_start", "user_engagement",
]);
const RESERVED_GA4_PREFIXES = ["firebase_", "google_", "ga_"];

// =====================================================
// PURCHASE PARAMETER HELPERS
// =====================================================

/**
 * GA4 event parameters are stored inside nested lists/maps (eventSettingsTable),
 * so look through the whole parameter tree. If "Send Ecommerce data" is on,
 * the values come from the dataLayer and nothing is missing.
 */
const getMissingPurchaseParameters = (tag: GTMItem): string[] => {
  if (getParamValue(tag, "sendEcommerceData").toLowerCase() === "true") return [];
  const strings = collectStrings(tag["parameter"]);
  return ["transaction_id", "value", "currency", "items"].filter((key) => !strings.has(key));
};

// =====================================================
// CLEANUP HELPERS
// =====================================================

/** JSON with sorted keys, so two items with the same settings give the same text. */
const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, v]) => `${JSON.stringify(key)}:${stableStringify(v)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
};

const sortedParameters = (obj: GTMItem): GTMItem[] =>
  getParameters(obj).slice().sort((a, b) => getString(a, "key").localeCompare(getString(b, "key")));

const sortedConditions = (obj: GTMItem, key: string): string[] =>
  getArray(obj, key)
    .map((condition) =>
      isItem(condition) ? stableStringify({ ...condition, parameter: sortedParameters(condition) }) : stableStringify(condition)
    )
    .sort();

/** Everything that defines how a tag behaves, ignoring its name, IDs and folder. */
const tagSignature = (tag: GTMItem): string =>
  stableStringify({
    type: getType(tag),
    parameter: sortedParameters(tag),
    firing: getFiringTriggerIds(tag).slice().sort(),
    blocking: getBlockingTriggerIds(tag).slice().sort(),
    option: getString(tag, "tagFiringOption"),
    paused: isPaused(tag),
    consent: getObject(tag, "consentSettings"),
    setup: tag["setupTag"] ?? null,
    teardown: tag["teardownTag"] ?? null,
  });

const triggerSignature = (trigger: GTMItem): string =>
  stableStringify({
    type: getType(trigger),
    paused: isPaused(trigger),
    filter: sortedConditions(trigger, "filter"),
    customEventFilter: sortedConditions(trigger, "customEventFilter"),
    autoEventFilter: sortedConditions(trigger, "autoEventFilter"),
    parameter: sortedParameters(trigger),
  });

const variableSignature = (variable: GTMItem): string =>
  stableStringify({
    type: getType(variable),
    parameter: sortedParameters(variable),
    format: variable["formatValue"] ?? null,
  });

const numericId = (item: GTMItem): number => Number(getAssetId(item)) || 0;

/**
 * Groups items with the same signature and returns only the extra copies:
 * in each group the oldest item (lowest ID) is kept, the rest are returned.
 */
const findExtraCopies = (items: GTMItem[], signature: (item: GTMItem) => string): GTMItem[] => {
  const groups = new Map<string, GTMItem[]>();
  items.forEach((item) => {
    const key = signature(item);
    const group = groups.get(key) || [];
    group.push(item);
    groups.set(key, group);
  });
  return Array.from(groups.values())
    .filter((group) => group.length > 1)
    .flatMap((group) => group.slice().sort((a, b) => numericId(a) - numericId(b)).slice(1));
};

/** Trigger IDs referenced by trigger groups (a group lists its members inside its parameters). */
const getTriggerGroupReferences = (data: GTMHealthData): Set<string> => {
  const ids = new Set<string>();
  data.triggers
    .filter((trigger) => getType(trigger).includes("group"))
    .forEach((group) =>
      collectStrings(group["parameter"]).forEach((value) => {
        if (/^\d+$/.test(value)) ids.add(value);
      })
    );
  return ids;
};

const triggerIdsReferencedBy = (tags: GTMItem[]): Set<string> => {
  const ids = new Set<string>();
  tags.forEach((tag) => [...getFiringTriggerIds(tag), ...getBlockingTriggerIds(tag)].forEach((id) => ids.add(id)));
  return ids;
};

const OLD_NAME_PATTERN = /\b(copy|old|backup|deprecated|legacy|obsolete|archive|archived|unused|do not use|delete me|to delete)\b/i;

// =====================================================
// AGE HELPERS
// =====================================================

/**
 * GTM stores a "fingerprint" on every tag/trigger/variable. In practice it is the last-edit time in
 * milliseconds. If it is missing or not a believable date, the age is unknown and age rules skip the item.
 */
const getLastModifiedMs = (item: GTMItem): number | null => {
  const raw = Number(getString(item, "fingerprint"));
  if (!Number.isFinite(raw)) return null;
  const earliest = Date.UTC(2010, 0, 1);
  return raw >= earliest && raw <= Date.now() + DAY_MS ? raw : null;
};

const daysSinceModified = (item: GTMItem): number | null => {
  const ts = getLastModifiedMs(item);
  return ts === null ? null : Math.floor((Date.now() - ts) / DAY_MS);
};

const isStalePausedTag = (tag: GTMItem): boolean => isPaused(tag) && (daysSinceModified(tag) ?? -1) >= STALE_PAUSED_DAYS;

// =====================================================
// LIVENESS HELPERS (which items can actually run)
// =====================================================

/**
 * A tag is live when it is not paused and at least one of its triggers can fire (or it is a setup/teardown tag).
 * A trigger is live when a live tag uses it. A variable is live when a live tag or live trigger uses it,
 * directly or through other live variables. Everything else only exists because of dead items.
 */
const computeLiveness = (data: GTMHealthData) => {
  const sequenced = getSequencedTagNames(data);
  const triggerById = new Map<string, GTMItem>();
  data.triggers.forEach((trigger) => triggerById.set(getTriggerId(trigger), trigger));

  const triggerCanFire = (id: string): boolean => {
    if (isBuiltInTriggerId(id)) return true;
    const trigger = triggerById.get(id);
    return trigger !== undefined && !isPaused(trigger);
  };

  const liveTags = data.tags.filter(
    (tag) => !isPaused(tag) && (sequenced.has(getName(tag).toLowerCase()) || getFiringTriggerIds(tag).some(triggerCanFire))
  );

  const liveTriggerIds = new Set<string>();
  liveTags.forEach((tag) => [...getFiringTriggerIds(tag), ...getBlockingTriggerIds(tag)].forEach((id) => liveTriggerIds.add(id)));

  // A live trigger group keeps its member triggers alive.
  const groups = data.triggers.filter((trigger) => getType(trigger).includes("group"));
  let changed = true;
  while (changed) {
    changed = false;
    groups.forEach((group) => {
      if (!liveTriggerIds.has(getTriggerId(group))) return;
      collectStrings(group["parameter"]).forEach((value) => {
        if (/^\d+$/.test(value) && !liveTriggerIds.has(value)) {
          liveTriggerIds.add(value);
          changed = true;
        }
      });
    });
  }

  const liveTriggers = data.triggers.filter((trigger) => liveTriggerIds.has(getTriggerId(trigger)) && !isPaused(trigger));

  const liveVariableNames = new Set<string>();
  [...liveTags, ...liveTriggers].forEach((item) =>
    extractReferencesFromObject(item).forEach((reference) => liveVariableNames.add(reference.toLowerCase()))
  );
  const variableByName = new Map<string, GTMItem>();
  data.variables.forEach((variable) => variableByName.set(getName(variable).toLowerCase(), variable));
  changed = true;
  while (changed) {
    changed = false;
    Array.from(liveVariableNames).forEach((name) => {
      const variable = variableByName.get(name);
      if (!variable) return;
      extractReferencesFromObject(variable).forEach((reference) => {
        const key = reference.toLowerCase();
        if (key !== name && !liveVariableNames.has(key)) {
          liveVariableNames.add(key);
          changed = true;
        }
      });
    });
  }

  return { liveTags, liveTriggerIds, liveVariableNames };
};

/** Names of variables referenced anywhere (tags, triggers, other variables), same logic as the unused-variable rule. */
const getReferencedVariableNames = (data: GTMHealthData): Set<string> => {
  const references = new Set<string>();
  [...data.tags, ...data.triggers].forEach((item) =>
    extractReferencesFromObject(item).forEach((reference) => references.add(reference.toLowerCase()))
  );
  data.variables.forEach((variable) => {
    const self = getName(variable).toLowerCase();
    extractReferencesFromObject(variable).forEach((reference) => {
      if (reference.toLowerCase() !== self) references.add(reference.toLowerCase());
    });
  });
  return references;
};

// =====================================================
// PATTERNS USED BY THE CLEANUP-SHEET RULES
// =====================================================

const PAGE_LOAD_TRIGGER_TYPES = new Set(["pageview", "domready", "windowloaded"]);

/** Tags that record a conversion and should fire once, on the confirmation step only. */
const isConversionTag = (tag: GTMItem): boolean =>
  getType(tag) === "awct" || isPurchaseTag(tag) || (isCustomHTMLTag(tag) && /conversion/i.test(getName(tag)));

/** True when the trigger has no conditions, or every condition only looks at the page hostname. */
const isHostnameOnlyTrigger = (trigger: GTMItem): boolean => {
  const conditions = getTriggerConditions(trigger);
  return conditions.length === 0 || conditions.every((condition) => /page hostname/i.test(getParamValue(condition, "arg0")));
};

const UI_EVENT_PATTERN = /footer|header|menu|social|\bnav(?:igation)?\b/i;
const ARTICLE_DATA_PATTERN = /article|author|byline|blog|post|keywords|sections|categor(?:y|ies)|content[\s_-]?type/i;

/** A condition such as: Click URL contains "gazette" (a short bare word, not negated). */
const isBareKeywordUrlCondition = (condition: GTMItem): boolean =>
  getParamValue(condition, "negate").toLowerCase() !== "true" &&
  getString(condition, "type").toLowerCase() === "contains" &&
  /click url/i.test(getParamValue(condition, "arg0")) &&
  /^[a-z0-9_-]{2,25}$/i.test(getParamValue(condition, "arg1").trim());

// =====================================================
// HELPERS FOR THE RULES BASED ON GOOGLE'S GUIDANCE
// =====================================================

/** Fires on "Initialization - All Pages" (or a trigger named like it), which is not the Consent Initialization trigger. */
const firesOnInitialization = (tag: GTMItem, data: GTMHealthData): boolean => {
  if (getFiringTriggerIds(tag).includes("2147479572")) return true;
  return getTriggerNamesForTag(tag, data).some((name) => name.includes("initialization") && !name.includes("consent"));
};

/** Rows of a GA4 Event tag's "Event Parameters" table. */
const getEventSettingsRows = (tag: GTMItem): GTMItem[] => {
  const table = getParameter(tag, "eventSettingsTable");
  return table ? getArray(table, "list").filter(isItem) : [];
};

/** Values stored under one key inside every row of a list parameter (for example the parameter names). */
const getRowValues = (rows: GTMItem[], key: string): string[] =>
  rows.flatMap((row) =>
    getArray(row, "map")
      .filter(isItem)
      .filter((entry) => getString(entry, "key") === key)
      .map((entry) => getString(entry, "value").trim())
  );

const getUserPropertyRows = (tag: GTMItem): GTMItem[] => {
  const table = getParameter(tag, "userProperties");
  return table ? getArray(table, "list").filter(isItem) : [];
};

const isOptimizeTag = (tag: GTMItem): boolean =>
  getType(tag) === "opt" ||
  (isCustomHTMLTag(tag) && /googleoptimize\.com|optimize\.js|async-hide|\bOPT-[A-Z0-9]{5,}\b/i.test(getHtml(tag)));

// Field names and variable names that suggest personal data (email, phone, name, address, ...).
const PII_FIELD_NAME_PATTERN =
  /^(?:e-?mail|user[_ -]?e-?mail|phone|phone[_ -]?number|mobile|first[_ -]?name|last[_ -]?name|full[_ -]?name|ssn|social[_ -]?security(?:[_ -]?number)?|date[_ -]?of[_ -]?birth|dob|street[_ -]?address|address)$/i;
const PII_VARIABLE_NAME_PATTERN = /e-?mail|phone|mobile|first[ _-]?name|last[ _-]?name|full[ _-]?name|\bssn\b|social[ _-]?security|birth|street|address/i;
const PII_IGNORED_PARAMETER_KEYS = new Set(["eventname", "measurementid", "tagid", "measurementidoverride", "sendecommercedata", "getecommercedatafrom"]);

const looksLikePii = (tag: GTMItem): boolean => {
  const parameters = getParameters(tag).filter((parameter) => !PII_IGNORED_PARAMETER_KEYS.has(getString(parameter, "key").toLowerCase()));
  return Array.from(collectStrings(parameters)).some(
    (value) => PII_FIELD_NAME_PATTERN.test(value.trim()) || extractVariableReferences(value).some((reference) => PII_VARIABLE_NAME_PATTERN.test(reference))
  );
};

// =====================================================
// RULE FACTORY
// =====================================================

type RuleOutcome = {
  passed: boolean;
  tags?: GTMItem[];
  triggers?: GTMItem[];
  variables?: GTMItem[];
  recommendation?: string;
};

const isProtectedItem = (item: GTMItem): boolean => PROTECTED_NAME_PATTERNS.some((pattern) => pattern.test(getName(item)));

/** Removes protected items from a deletion rule. If nothing is left, the rule passes. */
const applyProtection = (outcome: RuleOutcome): RuleOutcome => {
  const hadItems = Boolean(outcome.tags?.length || outcome.triggers?.length || outcome.variables?.length);
  if (!hadItems) return outcome;
  const tags = outcome.tags?.filter((item) => !isProtectedItem(item));
  const triggers = outcome.triggers?.filter((item) => !isProtectedItem(item));
  const variables = outcome.variables?.filter((item) => !isProtectedItem(item));
  const remaining = Boolean(tags?.length || triggers?.length || variables?.length);
  return { ...outcome, tags, triggers, variables, passed: outcome.passed || !remaining };
};

const defineRule = (
  id: string,
  title: string,
  description: string,
  severity: Severity,
  links: AssetType[],
  run: (data: GTMHealthData) => RuleOutcome
) => ({
  id,
  title,
  description,
  severity,
  check: (data: GTMHealthData): HealthCheckResult => {
    const raw = run(data);
    const outcome = DELETION_RULE_IDS.has(id) && PROTECTED_NAME_PATTERNS.length > 0 ? applyProtection(raw) : raw;
    const gtmLinks: Record<string, string> = {};
    links.forEach((type) => {
      gtmLinks[type] = buildGTMListUrl(type, data.accountId, data.containerId, data.workspaceId);
    });
    return {
      id,
      title,
      description,
      severity,
      passed: outcome.passed,
      ...(outcome.tags ? { affectedTags: mapTags(outcome.tags, data) } : {}),
      ...(outcome.triggers ? { affectedTriggers: mapTriggers(outcome.triggers, data) } : {}),
      ...(outcome.variables ? { affectedVariables: mapVariables(outcome.variables, data) } : {}),
      recommendation: outcome.passed ? "" : outcome.recommendation ?? "",
      gtmLinks,
    } as HealthCheckResult;
  },
});

// =====================================================
// HEALTHCHECK RULES
// =====================================================

export const healthCheckRules = [
  // ---------------------- HIGH RISK ----------------------

  defineRule("HC_HR_001", "Duplicate GA4 Config Tags Found", "Only one GA4 Google tag configuration should exist per Measurement ID. Several tags with different IDs are valid (multiple properties).", "HIGH", ["tags"], (data) => {
    const byId = new Map<string, GTMItem[]>();
    activeTags(data).filter(isGA4ConfigTag).forEach((tag) => {
      const id = getMeasurementId(tag).toLowerCase();
      if (!id) return;
      const group = byId.get(id) || [];
      group.push(tag);
      byId.set(id, group);
    });
    const duplicates = Array.from(byId.values()).filter((group) => group.length > 1).flat();
    return {
      passed: duplicates.length === 0,
      tags: duplicates,
      recommendation: `Found ${duplicates.length} active GA4 configuration tags that share the same Measurement ID. Keep one Google tag per Measurement ID to avoid duplicate page views.`,
    };
  }),

  defineRule("HC_HR_002", "Google Ads Tag Without Conversion Linker", "Google Ads tags detected but an active Conversion Linker tag is missing.", "HIGH", ["tags"], (data) => {
    const active = activeTags(data);
    const adsTags = active.filter(isGoogleAdsTag);
    const passed = adsTags.length === 0 || active.some(isConversionLinkerTag);
    return {
      passed,
      tags: passed ? [] : adsTags,
      recommendation: `Found ${adsTags.length} Google Ads tags without an active Conversion Linker. Add a Conversion Linker tag (usually on All Pages) for proper attribution.`,
    };
  }),

  defineRule("HC_HR_003", "Purchase Trigger Firing Multiple Same Platform Tags", "A purchase trigger should not fire multiple GA4 purchase tags for the same conversion event.", "HIGH", ["tags", "triggers"], (data) => {
    const triggerMap = new Map<string, GTMItem[]>();
    activeTags(data).filter(isPurchaseTag).forEach((tag) =>
      getFiringTriggerIds(tag).forEach((triggerId) => {
        const group = triggerMap.get(triggerId) || [];
        group.push(tag);
        triggerMap.set(triggerId, group);
      })
    );
    const duplicateGroups = Array.from(triggerMap.values()).filter(
      (tags) => tags.filter((tag) => isGA4EventTag(tag) && getParamValue(tag, "eventName").trim().toLowerCase() === "purchase").length > 1
    );
    return {
      passed: duplicateGroups.length === 0,
      tags: Array.from(new Set(duplicateGroups.flat())),
      recommendation: "Review purchase tags sharing the same trigger and consolidate duplicate purchase tracking.",
    };
  }),

  defineRule("HC_HR_004", "Purchase Tag Has Multiple Triggers", "Purchase tags should avoid unnecessary multiple firing triggers.", "HIGH", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => isPurchaseTag(tag) && getFiringTriggerIds(tag).length > 1);
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Review purchase trigger logic and use one controlled purchase trigger where possible." };
  }),

  defineRule("HC_HR_005", "Custom HTML Missing Try Catch", "Custom HTML tags with inline JavaScript should contain safe error handling where the script performs operations that may fail.", "HIGH", ["tags"], (data) => {
    // Only inline <script> code counts. Script loaders (<script src>), pixels and JSON-LD need no try/catch.
    const invalid = activeTags(data).filter(
      (tag) => isCustomHTMLTag(tag) && getInlineScripts(getHtml(tag)).some((body) => !/\btry\s*\{/i.test(body))
    );
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Review Custom HTML scripts and add appropriate try-catch handling where runtime failures are possible." };
  }),

  defineRule("HC_HR_006", "GA4 Event Without GA4 Configuration", "GA4 Event tags should have a valid, active GA4 Google tag configuration available.", "HIGH", ["tags"], (data) => {
    const active = activeTags(data);
    const invalid = active.some(isGA4ConfigTag) ? [] : active.filter(isGA4EventTag);
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Create a valid GA4 Google tag configuration before firing GA4 Event tags." };
  }),

  defineRule("HC_HR_007", "Missing Trigger Dependency", "Tags reference trigger IDs that do not exist in the workspace.", "HIGH", ["tags", "triggers"], (data) => {
    const triggerIds = new Set(data.triggers.map(getTriggerId).filter(Boolean));
    const invalid = data.tags.filter((tag) =>
      [...getFiringTriggerIds(tag), ...getBlockingTriggerIds(tag)].some((id) => !triggerIds.has(id) && !isBuiltInTriggerId(id))
    );
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Create the missing trigger or remove the broken trigger reference." };
  }),

  defineRule("HC_HR_008", "Missing Variable Dependency", "Active tags or triggers reference variables that do not exist.", "HIGH", ["tags", "triggers", "variables"], (data) => {
    const missing = getMissingVariableReferences(data);
    const tags = activeTags(data).filter((tag) => objectContainsMissingVariable(tag, missing));
    const triggers = data.triggers.filter((trigger) => objectContainsMissingVariable(trigger, missing));
    return {
      passed: tags.length === 0 && triggers.length === 0,
      tags,
      triggers,
      recommendation: `Create or correct the missing variable references: ${Array.from(missing).join(", ")}.`,
    };
  }),

  defineRule("HC_HR_009", "Legacy Universal Analytics Tag Found", "Universal Analytics tags are deprecated and should be removed or migrated.", "HIGH", ["tags"], (data) => {
    const invalid = data.tags.filter((tag) => {
      const type = getType(tag);
      return type === "ua" || type === "analytics" || type.includes("universal");
    });
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Remove legacy Universal Analytics tags and migrate tracking to GA4." };
  }),

  defineRule("HC_HR_010", "Purchase Tag Can Fire Unlimited Times", "Purchase and conversion tags set to fire an unlimited number of times can double-count revenue.", "HIGH", ["tags"], (data) => {
    const invalid = activeTags(data).filter(
      (tag) => isPurchaseTag(tag) && getString(tag, "tagFiringOption").trim().toLowerCase() === "unlimited"
    );
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: 'Set the tag firing option of purchase tags to "Once per event" so a repeated trigger cannot count the same order twice.',
    };
  }),

  // ---------------------- MEDIUM RISK ----------------------

  defineRule("HC_MR_001", "Purchase Event Missing Ecommerce Parameters", "Purchase tags should contain transaction_id, value, currency and items.", "MEDIUM", ["tags"], (data) => {
    const missing = new Set<string>();
    const invalid = activeTags(data).filter((tag) => {
      if (!isGA4EventTag(tag) || !isPurchaseTag(tag)) return false;
      // Parameters may live in an Event Settings variable we cannot inspect, so do not guess.
      if (getParamValue(tag, "eventSettingsVariable").trim()) return false;
      const tagMissing = getMissingPurchaseParameters(tag);
      tagMissing.forEach((key) => missing.add(key));
      return tagMissing.length > 0;
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: `Purchase tags are missing required parameters: ${Array.from(missing).join(", ")}. Enable "Send Ecommerce data" (Data Layer) or add them, and make sure each item has item_id and item_name.`,
    };
  }),

  defineRule("HC_MR_002", "GA4 Config Not Firing on All Pages", "The primary GA4 Google tag should normally fire on All Pages or Initialization.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter(isGA4ConfigTag).filter((tag) => !firesOnAllPagesOrInitialization(tag, data));
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Fire the primary GA4 Google tag on All Pages or Initialization, depending on your implementation." };
  }),

  defineRule("HC_MR_003", "Large Number of Custom JS Variables", "More than 25 Custom JavaScript variables were detected.", "MEDIUM", ["variables"], (data) => {
    const variables = data.variables.filter(isCustomJavaScriptVariable);
    const passed = variables.length <= 25;
    return {
      passed,
      variables: passed ? [] : variables,
      recommendation: `Found ${variables.length} Custom JavaScript variables. Reduce and consolidate JavaScript usage where possible.`,
    };
  }),

  defineRule("HC_MR_004", "Trigger Attached to Multiple Same Platform Tags", "A single trigger should not fire multiple GA4 tags that produce the same event.", "MEDIUM", ["triggers"], (data) => {
    const triggerMap = new Map<string, GTMItem[]>();
    activeTags(data).forEach((tag) =>
      getFiringTriggerIds(tag).forEach((triggerId) => {
        const group = triggerMap.get(triggerId) || [];
        group.push(tag);
        triggerMap.set(triggerId, group);
      })
    );
    const invalidIds = Array.from(triggerMap.entries())
      .filter(([, tags]) => {
        const ga4Events = tags.filter(isGA4EventTag);
        const eventNames = new Set(ga4Events.map((tag) => getParamValue(tag, "eventName").trim().toLowerCase()).filter(Boolean));
        return eventNames.size > 0 && eventNames.size < ga4Events.length;
      })
      .map(([id]) => id);
    const triggers = invalidIds.map((id) => getTriggerById(data, id)).filter((t): t is GTMItem => Boolean(t));
    return {
      passed: invalidIds.length === 0,
      triggers,
      recommendation: "Review triggers that fire duplicate GA4 events and differentiate or consolidate their firing conditions.",
    };
  }),

  defineRule("HC_MR_005", "GA4 Event Name Missing", "GA4 Event tags should define a valid event name.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => isGA4EventTag(tag) && !getParamValue(tag, "eventName").trim());
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Add a valid eventName parameter to every GA4 Event tag." };
  }),

  // HC_MR_006 (Duplicate GA4 Event Names) was removed: the same event name on different triggers
  // is normal (for example generate_lead per form). True duplicates are caught by HC_MR_004.

  defineRule("HC_MR_007", "Analytics Tags Missing Consent Setup", "Google analytics tags rely on Consent Mode. Without any consent setup in the container they may collect data before the user agrees.", "MEDIUM", ["tags"], (data) => {
    const hasConsentSetup = data.tags.some(isConsentRelatedTag);
    const invalid = hasConsentSetup
      ? []
      : activeTags(data).filter(isAnalyticsTag).filter((tag) => !hasConfiguredConsentSettings(tag));
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "No consent management or Consent Mode tag was found in this container. Add a CMP / Consent Mode setup on the Consent Initialization trigger, or configure consent settings on these tags. If consent is handled outside GTM, validate it there.",
    };
  }),

  defineRule("HC_MR_008", "Marketing Tags Missing Consent Settings", "Third-party marketing pixels need explicit consent settings. Google tags only need review when no consent setup exists.", "MEDIUM", ["tags"], (data) => {
    const hasConsentSetup = data.tags.some(isConsentRelatedTag);
    const invalid = activeTags(data).filter(isMarketingTag).filter((tag) => {
      if (isConsentRelatedTag(tag) || hasConfiguredConsentSettings(tag)) return false;
      if (GOOGLE_NATIVE_CONSENT_TYPES.has(getType(tag))) return !hasConsentSetup;
      return true;
    });
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Configure additional consent requirements (for example ad_storage) on marketing and advertising tags." };
  }),

  defineRule("HC_MR_009", "Consent Initialization Not Detected", "Consent configuration should be initialized before other tracking tags.", "MEDIUM", ["tags"], (data) => {
    const consentTags = activeTags(data).filter(isConsentRelatedTag);
    const passed = consentTags.length === 0 || consentTags.some((tag) => hasConsentInitializationTrigger(tag, data));
    return {
      passed,
      tags: passed ? [] : consentTags,
      recommendation: "Configure consent defaults or consent-management logic on the Consent Initialization trigger.",
    };
  }),

  defineRule("HC_MR_010", "Broad Regex Trigger Detected", "Overly broad regular expressions can cause unintended tag firing.", "MEDIUM", ["triggers"], (data) => {
    const invalid = data.triggers.filter((trigger) =>
      getTriggerConditions(trigger).some(
        (condition) =>
          getString(condition, "type").toLowerCase().includes("regex") && conditionValues(condition).some(isBroadRegex)
      )
    );
    return {
      passed: invalid.length === 0,
      triggers: invalid,
      recommendation: "Review broad regex conditions and replace .* or similarly unrestricted patterns with narrower matching rules.",
    };
  }),

  defineRule("HC_MR_011", "Custom Event Trigger Missing Event Name", "Custom Event triggers should define the event they listen for.", "MEDIUM", ["triggers"], (data) => {
    const invalid = data.triggers.filter((trigger) => {
      if (getType(trigger) !== "customevent") return false;
      // The event name is stored in customEventFilter -> parameter arg1.
      const hasName = getArray(trigger, "customEventFilter")
        .filter(isItem)
        .some((condition) => getParameters(condition).some((p) => getString(p, "key") === "arg1" && getString(p, "value").trim()));
      return !hasName && !getParamValue(trigger, "eventName").trim();
    });
    return { passed: invalid.length === 0, triggers: invalid, recommendation: "Define the custom event name for each Custom Event trigger." };
  }),

  defineRule("HC_MR_012", "Hardcoded Measurement ID Repeated", "The same GA4 Measurement ID is typed directly into several tags.", "MEDIUM", ["tags"], (data) => {
    const pattern = /^G-[A-Z0-9]{6,}$/i;
    const byId = new Map<string, GTMItem[]>();
    activeTags(data)
      .filter((tag) => isGA4ConfigTag(tag) || isGA4EventTag(tag))
      .forEach((tag) => {
        const id = getMeasurementId(tag);
        if (!pattern.test(id)) return;
        const group = byId.get(id.toUpperCase()) || [];
        group.push(tag);
        byId.set(id.toUpperCase(), group);
      });
    const invalid = Array.from(byId.values()).filter((group) => group.length > 1).flat();
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Store the GA4 Measurement ID in one Constant variable and reference it from every tag, so a property change needs one edit.",
    };
  }),

  defineRule("HC_MR_013", "Suspicious Custom HTML Detected", "Custom HTML contains potentially unsafe or unnecessary JavaScript patterns.", "MEDIUM", ["tags"], (data) => {
    const patterns = [/\beval\s*\(/i, /\bnew\s+Function\s*\(/i, /document\.write\s*\(/i, /javascript\s*:/i];
    const invalid = activeTags(data).filter((tag) => isCustomHTMLTag(tag) && patterns.some((p) => p.test(getHtml(tag))));
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Review Custom HTML for unsafe or unnecessary JavaScript patterns and replace them with safer implementations where possible.",
    };
  }),

  defineRule("HC_MR_014", "Large Custom HTML Tag", "Very large Custom HTML tags can reduce maintainability and performance.", "MEDIUM", ["tags"], (data) => {
    const invalid = data.tags.filter((tag) => isCustomHTMLTag(tag) && getHtml(tag).length > 10000);
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Move large custom scripts to a Custom Template or external implementation where appropriate." };
  }),

  defineRule("HC_MR_015", "Reserved or Invalid GA4 Event Names", "GA4 drops or rejects events that use reserved names or prefixes, or names longer than 40 characters.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter(isGA4EventTag).filter((tag) => {
      const name = getParamValue(tag, "eventName").trim();
      if (!name || name.includes("{{")) return false;
      const lower = name.toLowerCase();
      return name.length > 40 || RESERVED_GA4_EVENTS.has(lower) || RESERVED_GA4_PREFIXES.some((prefix) => lower.startsWith(prefix));
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Rename these events. Do not use reserved event names, the prefixes firebase_, google_ or ga_, or names over 40 characters.",
    };
  }),

  defineRule("HC_MR_016", "Custom HTML Loads Content Over HTTP", "Custom HTML loads a script, iframe or image over insecure http://, which browsers may block on https pages.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter(
      (tag) => isCustomHTMLTag(tag) && /<(?:script|iframe|img)\b[^>]*\bsrc\s*=\s*["']?http:\/\//i.test(getHtml(tag))
    );
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Change http:// sources to https:// so the content is not blocked as mixed content." };
  }),

  defineRule("HC_MR_017", "Click or Form Trigger Without Conditions", "Click, link click and form triggers with no conditions fire on every element, which wastes performance and can send wrong data.", "MEDIUM", ["triggers"], (data) => {
    const autoTypes = new Set(["click", "linkclick", "formsubmission"]);
    const used = getUsedTriggerIds(data);
    const invalid = data.triggers.filter(
      (trigger) =>
        autoTypes.has(getType(trigger)) &&
        !isPaused(trigger) &&
        used.has(getTriggerId(trigger)) &&
        getTriggerConditions(trigger).length === 0
    );
    return {
      passed: invalid.length === 0,
      triggers: invalid,
      recommendation: "Add conditions (for example Click ID, Click Classes or Page Path) so the trigger fires only on the intended element.",
    };
  }),

  // ---------------------- LOW RISK ----------------------

  defineRule("HC_LR_001", "Unused Tags Found", "Tags without firing triggers should be reviewed.", "LOW", ["tags"], (data) => {
    const sequenced = getSequencedTagNames(data);
    const invalid = data.tags.filter(
      (tag) => getFiringTriggerIds(tag).length === 0 && !isPaused(tag) && !sequenced.has(getName(tag).toLowerCase())
    );
    return { passed: invalid.length === 0, tags: invalid, recommendation: `Found ${invalid.length} tags without firing triggers.` };
  }),

  defineRule("HC_LR_002", "Paused Tags Found", `Recently paused tags (or paused tags with no edit date). Tags paused for more than ${STALE_PAUSED_DAYS} days are listed under HC_LR_027.`, "LOW", ["tags"], (data) => {
    const invalid = data.tags.filter((tag) => isPaused(tag) && !isStalePausedTag(tag));
    return { passed: invalid.length === 0, tags: invalid, recommendation: `Found ${invalid.length} paused tags. Decide whether to re-enable or delete them.` };
  }),

  defineRule("HC_LR_003", "Unused Variables Found", "Variables not used inside tags, triggers or other variables should be reviewed.", "LOW", ["variables"], (data) => {
    const references = new Set<string>();
    [...data.tags, ...data.triggers].forEach((item) =>
      extractReferencesFromObject(item).forEach((r) => references.add(r.toLowerCase()))
    );
    // Variables can also be used by other variables (lookup tables, JS macros, etc.).
    data.variables.forEach((variable) => {
      const self = getName(variable).toLowerCase();
      extractReferencesFromObject(variable).forEach((r) => {
        if (r.toLowerCase() !== self) references.add(r.toLowerCase());
      });
    });
    const invalid = data.variables.filter((variable) => {
      const name = getName(variable);
      return Boolean(name) && !references.has(name.toLowerCase());
    });
    return { passed: invalid.length === 0, variables: invalid, recommendation: `Found ${invalid.length} unused variables.` };
  }),

  defineRule("HC_LR_004", "Large Number of Tags", "Large containers require optimization and cleanup.", "LOW", ["tags"], (data) => ({
    passed: data.tags.length < 300,
    recommendation: `Container contains ${data.tags.length} tags. Review and optimize tag structure.`,
  })),

  defineRule("HC_LR_005", "Large Number of Triggers", "Large trigger setups require optimization and cleanup.", "LOW", ["triggers"], (data) => ({
    passed: data.triggers.length < 200,
    recommendation: `Container contains ${data.triggers.length} triggers. Review and optimize trigger structure.`,
  })),

  defineRule("HC_LR_006", "Unused Triggers Found", "Triggers that are not referenced by any tag should be reviewed.", "LOW", ["triggers"], (data) => {
    const used = new Set<string>();
    data.tags.forEach((tag) => {
      getFiringTriggerIds(tag).forEach((id) => used.add(id));
      getBlockingTriggerIds(tag).forEach((id) => used.add(id));
    });
    // Trigger groups reference other triggers by ID inside their parameters.
    data.triggers.filter((t) => getType(t).includes("group")).forEach((group) =>
      collectStrings(group["parameter"]).forEach((value) => {
        if (/^\d+$/.test(value)) used.add(value);
      })
    );
    const invalid = data.triggers.filter((trigger) => {
      const id = getTriggerId(trigger);
      return Boolean(id) && !used.has(id);
    });
    return { passed: invalid.length === 0, triggers: invalid, recommendation: `Found ${invalid.length} unused triggers. Review and remove triggers that are no longer required.` };
  }),

  defineRule("HC_LR_007", "Paused Triggers Found", "Paused triggers should be reviewed before publishing.", "LOW", ["triggers"], (data) => {
    const invalid = data.triggers.filter(isPaused);
    return { passed: invalid.length === 0, triggers: invalid, recommendation: `Found ${invalid.length} paused triggers.` };
  }),

  defineRule("HC_LR_008", "Test or Debug Tags Found", "Tags with test, debug, temporary or development naming should be reviewed.", "LOW", ["tags"], (data) => {
    const pattern = /\b(test|testing|debug|temporary|temp|dev)\b/i;
    const invalid = data.tags.filter((tag) => pattern.test(getName(tag)));
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Review test/debug tags and remove them before production publishing." };
  }),

  defineRule("HC_LR_009", "Generic Tag Names Found", "Generic names make GTM containers difficult to maintain.", "LOW", ["tags"], (data) => {
    const generic = new Set(["tag", "tag 1", "tag 2", "new tag", "html", "test tag", "copy"]);
    const invalid = data.tags.filter((tag) => generic.has(getName(tag).toLowerCase()));
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Rename generic tags using descriptive names that explain their purpose." };
  }),

  defineRule("HC_LR_010", "Duplicate Tag, Trigger and Variable Names", "Duplicate asset names can make containers difficult to maintain.", "LOW", ["tags", "triggers", "variables"], (data) => {
    const tags = findDuplicateGroups(data.tags).flat();
    const triggers = findDuplicateGroups(data.triggers).flat();
    const variables = findDuplicateGroups(data.variables).flat();
    return {
      passed: tags.length === 0 && triggers.length === 0 && variables.length === 0,
      tags,
      triggers,
      variables,
      recommendation: "Rename duplicate assets using a consistent naming convention.",
    };
  }),

  defineRule("HC_LR_011", "Recommended GA4 Events Missing", "Common ecommerce GA4 events should be reviewed when ecommerce tracking is implemented.", "LOW", ["tags"], (data) => {
    const eventNames = new Set(activeTags(data).filter(isGA4EventTag).map((tag) => getParamValue(tag, "eventName").trim().toLowerCase()).filter(Boolean));
    const hasEcommerce = ["purchase", "add_to_cart", "begin_checkout", "view_item"].some((e) => eventNames.has(e));
    if (!hasEcommerce) return { passed: true };
    const missing = ["view_item", "add_to_cart", "begin_checkout", "purchase"].filter((e) => !eventNames.has(e));
    return { passed: missing.length === 0, recommendation: `Recommended GA4 ecommerce events not detected: ${missing.join(", ")}.` };
  }),

  defineRule("HC_LR_012", "Large Number of Variables", "A very large variable collection may indicate container clutter.", "LOW", ["variables"], (data) => ({
    passed: data.variables.length < 300,
    recommendation: `Container contains ${data.variables.length} variables. Review unused and duplicated variables.`,
  })),

  defineRule("HC_LR_013", "Inconsistent GA4 Event Naming", "GA4 event names should follow consistent lowercase snake_case naming.", "LOW", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => {
      if (!isGA4EventTag(tag)) return false;
      const eventName = getParamValue(tag, "eventName").trim();
      // Dynamic names such as {{Event}} cannot be judged here.
      if (!eventName || eventName.includes("{{")) return false;
      return !/^[a-z][a-z0-9_]*$/.test(eventName);
    });
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Use lowercase GA4 event names with letters, numbers and underscores." };
  }),

  defineRule("HC_LR_014", "Debug Code Left in Custom HTML", "console.log, debugger or alert calls in production Custom HTML add noise and can expose data.", "LOW", ["tags"], (data) => {
    const pattern = /\bconsole\.(?:log|debug|info)\s*\(|\bdebugger\b|\balert\s*\(/i;
    const invalid = activeTags(data).filter(
      (tag) => isCustomHTMLTag(tag) && getInlineScripts(getHtml(tag)).some((body) => pattern.test(body))
    );
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Remove console.log, debugger and alert calls before publishing. console.error inside error handling is fine." };
  }),

  defineRule("HC_LR_015", "Too Many Tags Fire on All Pages", "A large number of tags on every page load slows the site.", "LOW", ["tags"], (data) => {
    const onAllPages = activeTags(data).filter((tag) => firesOnAllPagesOrInitialization(tag, data));
    const passed = onAllPages.length <= 20;
    return {
      passed,
      tags: passed ? [] : onAllPages,
      recommendation: `${onAllPages.length} active tags fire on All Pages or Initialization. Move tags that are not needed on every page to more specific triggers.`,
    };
  }),

  defineRule("HC_LR_016", "Container Not Organized in Folders", "Large containers are hard to maintain when most items are not placed in folders.", "LOW", ["tags", "triggers", "variables"], (data) => {
    const all = [...data.tags, ...data.triggers, ...data.variables];
    if (all.length < 60) return { passed: true };
    const withoutFolder = all.filter((item) => !getString(item, "parentFolderId").trim()).length;
    const passed = withoutFolder / all.length <= 0.8;
    return {
      passed,
      recommendation: `${withoutFolder} of ${all.length} items are not in a folder. Group tags, triggers and variables into folders by purpose (for example GA4, Ads, Consent).`,
    };
  }),

  defineRule("HC_LR_017", "GA4 Event Uses a Measurement ID With No Matching Google Tag", "A GA4 Event tag sends to a Measurement ID that no Google tag in this container uses.", "LOW", ["tags"], (data) => {
    const active = activeTags(data);
    const configIds = new Set(
      active
        .filter(isGA4ConfigTag)
        .map((tag) => getMeasurementId(tag).toLowerCase())
        .filter((id) => id && !id.includes("{{"))
    );
    if (configIds.size === 0) return { passed: true };
    const invalid = active.filter((tag) => {
      if (!isGA4EventTag(tag)) return false;
      const id = getMeasurementId(tag).toLowerCase();
      return /^g-[a-z0-9]+$/.test(id) && !configIds.has(id);
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Check that these events should go to a property without a Google tag here. If not, correct the Measurement ID.",
    };
  }),

  // ---------------------- CLEANUP ----------------------
  // These rules find items that can be reviewed and removed. Always check an item in GTM
  // (and use Preview Mode) before deleting it.

  defineRule("HC_LR_018", "Duplicate Tags With Identical Configuration", "Tags with the same type, settings and triggers do the same job twice. Only the extra copies are listed; the oldest one in each group is kept.", "LOW", ["tags"], (data) => {
    const invalid = findExtraCopies(data.tags, tagSignature);
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: `Found ${invalid.length} extra copies of tags that are identical to another tag. Delete the copies and keep one.`,
    };
  }),

  defineRule("HC_LR_019", "Duplicate Triggers With Identical Conditions", "Triggers with the same type and conditions are redundant. Only the extra copies are listed; the oldest one in each group is kept.", "LOW", ["triggers"], (data) => {
    const invalid = findExtraCopies(data.triggers, triggerSignature);
    return {
      passed: invalid.length === 0,
      triggers: invalid,
      recommendation: `Found ${invalid.length} extra triggers identical to another trigger. Point the tags that use them to the one you keep, then delete the copies.`,
    };
  }),

  defineRule("HC_LR_020", "Duplicate Variables With Identical Configuration", "Variables with the same type and settings are redundant. Only the extra copies are listed; the oldest one in each group is kept.", "LOW", ["variables"], (data) => {
    const invalid = findExtraCopies(data.variables, variableSignature);
    return {
      passed: invalid.length === 0,
      variables: invalid,
      recommendation: `Found ${invalid.length} extra variables identical to another variable. Update any reference to use the one you keep, then delete the copies.`,
    };
  }),

  defineRule("HC_LR_021", "Tags Attached Only to Paused Triggers", "Active tags whose every trigger is paused never fire.", "LOW", ["tags", "triggers"], (data) => {
    const pausedTriggerIds = new Set(data.triggers.filter(isPaused).map(getTriggerId).filter(Boolean));
    const invalid = activeTags(data).filter((tag) => {
      const ids = getFiringTriggerIds(tag);
      return ids.length > 0 && ids.every((id) => pausedTriggerIds.has(id));
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "These tags can never fire. Unpause the trigger if they are still needed, otherwise remove the tags.",
    };
  }),

  defineRule("HC_LR_022", "Triggers Used Only by Paused or Dead Tags", "Triggers that no working tag uses (only paused tags, or tags that can never fire) are cleanup candidates.", "LOW", ["triggers"], (data) => {
    const { liveTriggerIds } = computeLiveness(data);
    const referencedByAnyTag = triggerIdsReferencedBy(data.tags);
    const groupRefs = getTriggerGroupReferences(data);
    const invalid = data.triggers.filter((trigger) => {
      const id = getTriggerId(trigger);
      return Boolean(id) && (referencedByAnyTag.has(id) || groupRefs.has(id)) && !liveTriggerIds.has(id);
    });
    return {
      passed: invalid.length === 0,
      triggers: invalid,
      recommendation: "Only paused or non-firing tags use these triggers. If you delete those tags, delete these triggers as well.",
    };
  }),

  defineRule("HC_LR_023", "Variables Used Only by Paused, Unused or Dead Items", "Variables referenced only by paused tags, tags with no trigger, unused triggers, or other dead variables are cleanup candidates.", "LOW", ["variables"], (data) => {
    const { liveVariableNames } = computeLiveness(data);
    const referenced = getReferencedVariableNames(data);
    const invalid = data.variables.filter((variable) => {
      const name = getName(variable).toLowerCase();
      // Variables nobody references at all belong to HC_LR_003.
      return Boolean(name) && referenced.has(name) && !liveVariableNames.has(name);
    });
    return {
      passed: invalid.length === 0,
      variables: invalid,
      recommendation: "These variables are attached only to paused tags, unused tags or unused triggers. Remove them together with those items.",
    };
  }),

  defineRule("HC_LR_024", "Empty Custom HTML Tags", "Custom HTML tags with no code do nothing.", "LOW", ["tags"], (data) => {
    const invalid = data.tags.filter((tag) => isCustomHTMLTag(tag) && !getHtml(tag).trim());
    return { passed: invalid.length === 0, tags: invalid, recommendation: "Delete Custom HTML tags that contain no code." };
  }),

  defineRule("HC_LR_025", "Expired Scheduled Tags", "Tags with a schedule end date in the past no longer fire.", "LOW", ["tags"], (data) => {
    const now = Date.now();
    const invalid = data.tags.filter((tag) => {
      const end = Number(tag["scheduleEndMs"]);
      return Number.isFinite(end) && end > 0 && end < now;
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "The schedule of these tags has ended. Delete them if the campaign is over, or extend the schedule.",
    };
  }),

  defineRule("HC_LR_026", "Copied, Old or Deprecated Item Names", 'Names containing words like "copy", "old", "backup" or "deprecated" often mark leftovers that should be reviewed.', "LOW", ["tags", "triggers", "variables"], (data) => {
    const tags = data.tags.filter((tag) => OLD_NAME_PATTERN.test(getName(tag)));
    const triggers = data.triggers.filter((trigger) => OLD_NAME_PATTERN.test(getName(trigger)));
    const variables = data.variables.filter((variable) => OLD_NAME_PATTERN.test(getName(variable)));
    return {
      passed: tags.length === 0 && triggers.length === 0 && variables.length === 0,
      tags,
      triggers,
      variables,
      recommendation: "Review these items. Delete leftovers, or rename the ones you still need so their purpose is clear.",
    };
  }),

  // ---------------------- FROM THE CLEANUP SHEET ----------------------

  defineRule("HC_MR_018", "Many Scroll Triggers on One Tag", "A tag fired by several separate scroll depth triggers should use one scroll trigger with multiple thresholds.", "MEDIUM", ["tags", "triggers"], (data) => {
    const invalid = activeTags(data).filter(
      (tag) =>
        getFiringTriggerIds(tag).filter((id) => {
          const trigger = getTriggerById(data, id);
          return trigger !== undefined && getType(trigger) === "scrolldepth";
        }).length >= 3
    );
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Replace the separate scroll depth triggers with one Scroll Depth trigger that lists every percentage, send {{Scroll Depth Threshold}} as the event parameter, then delete the extra triggers.",
    };
  }),

  defineRule("HC_MR_019", "Conversion Tag Fires on Every Page of a Host", "Conversion and purchase tags should fire on the confirmation step only, not on every page of a checkout or account area.", "HIGH", ["tags", "triggers"], (data) => {
    const invalid = activeTags(data).filter((tag) => {
      if (!isConversionTag(tag)) return false;
      return getFiringTriggerIds(tag).some((id) => {
        if (isBuiltInAllPagesTriggerId(id)) return true;
        const trigger = getTriggerById(data, id);
        return trigger !== undefined && PAGE_LOAD_TRIGGER_TYPES.has(getType(trigger)) && isHostnameOnlyTrigger(trigger);
      });
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "These conversion tags fire on every page of a site or host. Fire them from the confirmation event or a specific thank-you URL, or conversions will be over-counted. Confirm the intended behavior with the client.",
    };
  }),

  defineRule("HC_MR_020", "Navigation Event Sends Article Data", "Footer, header, menu and social click events should not send article or blog parameters.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => {
      if (!isGA4EventTag(tag)) return false;
      const looksLikeUiEvent = UI_EVENT_PATTERN.test(getName(tag)) || getTriggerNamesForTag(tag, data).some((name) => UI_EVENT_PATTERN.test(name));
      if (!looksLikeUiEvent) return false;
      return extractReferencesFromObject(tag["parameter"]).some((reference) => ARTICLE_DATA_PATTERN.test(reference));
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Remove article-related parameters from these interaction events, or fill them from variables that describe the clicked element (for example Click Text or Click Classes).",
    };
  }),

  defineRule("HC_MR_021", "Another GTM Container Loaded From Custom HTML", "Custom HTML that loads a second GTM container usually duplicates tracking and is hard to maintain.", "MEDIUM", ["tags"], (data) => {
    const invalid = data.tags.filter((tag) => isCustomHTMLTag(tag) && /googletagmanager\.com\/(?:gtm\.js|ns\.html)/i.test(getHtml(tag)));
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Check whether the second container is still needed. If not, delete these tags. If it is, load it directly on the site and not through Custom HTML.",
    };
  }),

  defineRule("HC_MR_022", "Ecommerce dataLayer Push Without Clearing", "A Custom HTML ecommerce push should first run dataLayer.push({ ecommerce: null }) so old items do not carry over.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter(
      (tag) =>
        isCustomHTMLTag(tag) &&
        getInlineScripts(getHtml(tag)).some(
          (body) => /dataLayer\s*\.\s*push\s*\(/i.test(body) && /\becommerce\s*:\s*\{/.test(body) && !/\becommerce\s*:\s*null\b/.test(body)
        )
    );
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Add dataLayer.push({ ecommerce: null }); before each ecommerce push so the previous ecommerce object is cleared.",
    };
  }),

  defineRule("HC_MR_023", "Link Click Trigger Matches Every Internal Link", "A link click trigger whose only condition is Click URL contains a short word (such as the site name) fires on almost every link.", "MEDIUM", ["triggers"], (data) => {
    const used = getUsedTriggerIds(data);
    const invalid = data.triggers.filter((trigger) => {
      if (!["linkclick", "click"].includes(getType(trigger)) || isPaused(trigger) || !used.has(getTriggerId(trigger))) return false;
      const conditions = getTriggerConditions(trigger);
      return conditions.length > 0 && conditions.every(isBareKeywordUrlCondition);
    });
    return {
      passed: invalid.length === 0,
      triggers: invalid,
      recommendation: "Confirm with the client whether every internal link click is needed. If not, narrow the trigger (for example by Click Classes or a specific path) or remove it.",
    };
  }),

  defineRule("HC_LR_027", "Paused Tags Inactive for a Long Time", `Tags paused and not edited for ${STALE_PAUSED_DAYS}+ days can usually be deleted once the client approves.`, "LOW", ["tags"], (data) => {
    const invalid = data.tags.filter(isStalePausedTag);
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: `Found ${invalid.length} tags paused and untouched for over ${STALE_PAUSED_DAYS} days. Get approval, then delete them.`,
    };
  }),

  defineRule("HC_LR_028", "Active Custom HTML Not Reviewed for Over a Year", `Active Custom HTML tags not edited for ${STALE_ACTIVE_HTML_DAYS}+ days may belong to vendors the client no longer uses.`, "LOW", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => isCustomHTMLTag(tag) && (daysSinceModified(tag) ?? -1) >= STALE_ACTIVE_HTML_DAYS);
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Ask the client whether each of these scripts is still required and who owns it. Delete the ones that are not.",
    };
  }),

  defineRule("HC_LR_029", "Legacy Universal Analytics Settings Variables", "Google Analytics settings variables belong to Universal Analytics, which no longer collects data.", "LOW", ["variables"], (data) => {
    const invalid = data.variables.filter((variable) => getType(variable) === "gas");
    return {
      passed: invalid.length === 0,
      variables: invalid,
      recommendation: "Delete these Universal Analytics settings variables after removing the legacy tags that use them.",
    };
  }),

  // ---------------------- FROM GOOGLE'S OWN GUIDANCE ----------------------

  defineRule("HC_MR_024", "Non-Consent Tag Fires on Consent Initialization", "Google says the Consent Initialization trigger is only for tags that set or update consent. All other tags should use a page trigger such as Initialization.", "MEDIUM", ["tags", "triggers"], (data) => {
    const invalid = activeTags(data).filter((tag) => !isConsentRelatedTag(tag) && hasConsentInitializationTrigger(tag, data));
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Move these tags to the Initialization - All Pages trigger (or another page trigger). Keep Consent Initialization for the consent management tag and consent defaults only.",
    };
  }),

  defineRule("HC_MR_025", "Possible Personal Data Sent to Google Analytics", "Google policy forbids sending data Google could recognize as personally identifiable information (PII) to Analytics. These GA4 tags use field or variable names that suggest email, phone, name or address.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => (isGA4EventTag(tag) || isGA4ConfigTag(tag)) && looksLikePii(tag));
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Check what these tags really send. Remove email, phone, name and address values from Google Analytics events, user properties and user_id. This is a name-based check, so confirm in Preview Mode before changing anything.",
    };
  }),

  defineRule("HC_MR_026", "GA4 Event Has More Than 25 Parameters", "Google Analytics records up to 25 event parameters per event and ignores the rest.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => isGA4EventTag(tag) && getEventSettingsRows(tag).length > 25);
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Reduce each of these events to 25 parameters or fewer, otherwise the extra parameters are not collected.",
    };
  }),

  defineRule("HC_MR_027", "GA4 Parameter or User Property Name Too Long", "GA4 limits event parameter names to 40 characters, user property names to 24 characters, and user properties to 25 per property.", "MEDIUM", ["tags"], (data) => {
    const invalid = activeTags(data).filter((tag) => {
      if (!isGA4EventTag(tag) && !isGA4ConfigTag(tag)) return false;
      const parameterNames = getRowValues(getEventSettingsRows(tag), "parameter").filter((name) => name && !name.includes("{{"));
      const userRows = getUserPropertyRows(tag);
      const userNames = getRowValues(userRows, "name").filter((name) => name && !name.includes("{{"));
      return parameterNames.some((name) => name.length > 40) || userNames.some((name) => name.length > 24) || userRows.length > 25;
    });
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Shorten parameter names to 40 characters or fewer and user property names to 24 characters or fewer. GA4 does not record the ones that are longer.",
    };
  }),

  defineRule("HC_LR_030", "Google Tag Not Fired on Initialization - All Pages", "Google recommends firing the Google tag on the Initialization - All Pages trigger so it loads before other tags.", "LOW", ["tags"], (data) => {
    const invalid = activeTags(data).filter(
      (tag) => isGA4ConfigTag(tag) && firesOnAllPagesOrInitialization(tag, data) && !firesOnInitialization(tag, data)
    );
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Change the trigger of these Google tags to Initialization - All Pages so they fire before the tags that depend on them.",
    };
  }),

  defineRule("HC_LR_031", "Static JavaScript in Custom HTML", "Google advises against keeping static JavaScript in Tag Manager. A file on your site is cached by the browser and served by a CDN.", "LOW", ["tags"], (data) => {
    const invalid = activeTags(data).filter(
      (tag) => isCustomHTMLTag(tag) && getInlineScripts(getHtml(tag)).some((body) => body.length >= STATIC_SCRIPT_MIN_LENGTH && !/\{\{/.test(body))
    );
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Move this fixed code to a JavaScript file on the site (or a custom template) and load it from there. Keep only the parts that use GTM variables in the tag.",
    };
  }),

  defineRule("HC_LR_032", "Very Long Lookup Table Variable", `Google warns that an excessively long Lookup Table can reduce performance. Tables over ${LOOKUP_TABLE_MAX_ROWS} rows are flagged.`, "LOW", ["variables"], (data) => {
    const invalid = data.variables.filter((variable) => {
      if (getType(variable) !== "smm") return false;
      const table = getParameter(variable, "map");
      return (table ? getArray(table, "list").length : 0) > LOOKUP_TABLE_MAX_ROWS;
    });
    return {
      passed: invalid.length === 0,
      variables: invalid,
      recommendation: "Replace long Lookup Tables with a RegEx Table variable, or split the logic, as Google recommends.",
    };
  }),

  defineRule("HC_LR_033", "Discontinued Google Optimize Tags", "Google Optimize was discontinued on September 30, 2023, so its tags and anti-flicker snippets do nothing useful.", "LOW", ["tags"], (data) => {
    const invalid = data.tags.filter(isOptimizeTag);
    return {
      passed: invalid.length === 0,
      tags: invalid,
      recommendation: "Delete the Google Optimize tag and any anti-flicker snippet. If you moved to another testing tool, load that tool's own code instead.",
    };
  }),
];

// =====================================================
// CLEANUP HEALTHCHECK
// A focused subset for "what can be cleaned up in this container".
// =====================================================

export const cleanupRuleIds: string[] = [
  "HC_LR_001", // Unused tags
  "HC_LR_002", // Paused tags
  "HC_LR_003", // Unused variables
  "HC_LR_004", // Large number of tags
  "HC_LR_005", // Large number of triggers
  "HC_LR_006", // Unused triggers
  "HC_LR_007", // Paused triggers
  "HC_LR_008", // Test or debug tags
  "HC_LR_009", // Generic tag names
  "HC_LR_010", // Duplicate names
  "HC_LR_012", // Large number of variables
  "HC_LR_014", // Debug code left in Custom HTML
  "HC_LR_016", // Not organized in folders
  "HC_LR_018", // Duplicate tags
  "HC_LR_019", // Duplicate triggers
  "HC_LR_020", // Duplicate variables
  "HC_LR_021", // Tags on paused triggers
  "HC_LR_022", // Triggers used only by paused tags
  "HC_LR_023", // Variables used only by paused tags
  "HC_LR_024", // Empty Custom HTML
  "HC_LR_025", // Expired scheduled tags
  "HC_LR_026", // Copied / old / deprecated names
  "HC_LR_027", // Paused tags inactive for a long time
  "HC_LR_028", // Active Custom HTML not reviewed for over a year
  "HC_LR_029", // Legacy UA settings variables
  "HC_MR_021", // Another GTM container loaded from Custom HTML
  "HC_LR_033", // Discontinued Google Optimize tags
];

/** The wording your cleanup sheet uses in its "Approval Required" column. */
export type CleanupAction = "Need to Delete" | "Needs to be reviewed by client" | "Need to fixed";

/** Which action a failed rule maps to in the cleanup sheet. Rules not listed need no sheet action. */
export const cleanupActionByRule: Record<string, CleanupAction> = {
  // Delete
  HC_HR_009: "Need to Delete",
  HC_LR_001: "Need to Delete", HC_LR_002: "Need to Delete", HC_LR_003: "Need to Delete",
  HC_LR_006: "Need to Delete", HC_LR_007: "Need to Delete", HC_LR_018: "Need to Delete",
  HC_LR_019: "Need to Delete", HC_LR_020: "Need to Delete", HC_LR_021: "Need to Delete",
  HC_LR_022: "Need to Delete", HC_LR_023: "Need to Delete", HC_LR_024: "Need to Delete",
  HC_LR_025: "Need to Delete", HC_LR_027: "Need to Delete", HC_LR_029: "Need to Delete",
  // Needs the client's answer first
  HC_MR_019: "Needs to be reviewed by client", HC_MR_021: "Needs to be reviewed by client",
  HC_MR_023: "Needs to be reviewed by client", HC_LR_008: "Needs to be reviewed by client",
  HC_LR_026: "Needs to be reviewed by client", HC_LR_028: "Needs to be reviewed by client",
  // Fix
  HC_HR_001: "Need to fixed", HC_HR_003: "Need to fixed", HC_HR_004: "Need to fixed",
  HC_HR_005: "Need to fixed", HC_HR_006: "Need to fixed", HC_HR_007: "Need to fixed",
  HC_HR_008: "Need to fixed", HC_HR_010: "Need to fixed", HC_MR_001: "Need to fixed",
  HC_MR_004: "Need to fixed", HC_MR_005: "Need to fixed", HC_MR_010: "Need to fixed",
  HC_MR_011: "Need to fixed", HC_MR_015: "Need to fixed", HC_MR_016: "Need to fixed",
  HC_MR_017: "Need to fixed", HC_MR_018: "Need to fixed", HC_MR_020: "Need to fixed",
  HC_MR_022: "Need to fixed", HC_MR_024: "Need to fixed", HC_MR_026: "Need to fixed",
  HC_MR_027: "Need to fixed", HC_LR_030: "Need to fixed", HC_LR_032: "Need to fixed",
  // Delete / review
  HC_LR_033: "Need to Delete",
  HC_MR_025: "Needs to be reviewed by client",
  HC_LR_031: "Needs to be reviewed by client",
};

export const getCleanupAction = (ruleId: string): CleanupAction | undefined => cleanupActionByRule[ruleId];

export const gtmCleanupRules = healthCheckRules.filter((rule) => cleanupRuleIds.includes(rule.id));

export type CleanupSummary = {
  results: HealthCheckResult[];
  failedRules: number;
  /** Distinct items flagged by at least one failed cleanup rule. */
  candidates: { tags: number; triggers: number; variables: number };
};

/** Runs only the cleanup rules and counts the distinct items that could be reviewed or removed. */
export const runCleanupHealthCheck = (data: GTMHealthData): CleanupSummary => {
  const results = gtmCleanupRules.map((rule) => rule.check(data));
  const distinct = (lists: (AffectedItem[] | undefined)[]): number =>
    new Set(lists.flatMap((list) => (list ?? []).map((item) => item.id || item.name))).size;
  const failed = results.filter((result) => !result.passed);
  return {
    results,
    failedRules: failed.length,
    candidates: {
      tags: distinct(failed.map((result) => result.affectedTags)),
      triggers: distinct(failed.map((result) => result.affectedTriggers)),
      variables: distinct(failed.map((result) => result.affectedVariables)),
    },
  };
};

// =====================================================
// GOOGLE REFERENCES
// Pages in Google's own documentation that back a rule. Show them as a "Learn more" link next to a finding.
// =====================================================

const GTM_EFFICIENCY = "https://support.google.com/tagmanager/answer/2772488";
const GA4_LIMITS = "https://support.google.com/analytics/answer/9267744";
const GTM_CONSENT = "https://support.google.com/tagmanager/answer/10718549";
const GTM_PAGE_TRIGGERS = "https://support.google.com/tagmanager/answer/7679319";
const GOOGLE_TAG_SETUP = "https://support.google.com/tagmanager/answer/15756616";
const GA_PII = "https://support.google.com/analytics/answer/6366371";
const GTM_UA_LEGACY = "https://support.google.com/tagmanager/topic/13389702";

export const ruleReferences: Record<string, string> = {
  HC_HR_009: GTM_UA_LEGACY,
  HC_LR_029: GTM_UA_LEGACY,
  HC_LR_001: GTM_EFFICIENCY,
  HC_LR_003: GTM_EFFICIENCY,
  HC_MR_003: GTM_EFFICIENCY,
  HC_MR_014: GTM_EFFICIENCY,
  HC_LR_031: GTM_EFFICIENCY,
  HC_LR_032: GTM_EFFICIENCY,
  HC_LR_004: GTM_EFFICIENCY,
  HC_MR_009: GTM_CONSENT,
  HC_MR_024: GTM_CONSENT,
  HC_MR_007: GTM_CONSENT,
  HC_MR_008: GTM_CONSENT,
  HC_MR_017: GTM_PAGE_TRIGGERS,
  HC_MR_002: GOOGLE_TAG_SETUP,
  HC_LR_030: GOOGLE_TAG_SETUP,
  HC_MR_015: GA4_LIMITS,
  HC_MR_026: GA4_LIMITS,
  HC_MR_027: GA4_LIMITS,
  HC_MR_025: GA_PII,
};

export default healthCheckRules;