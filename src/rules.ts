export type CleanupRule = {
	description?: string;
	pattern: string;
	replacement: string;
	flags?: string;
};

export type RuleGroup = {
	name: string;
	rules: CleanupRule[];
};

export type RuleResult = {
	updatedText: string;
	applied: { description: string; count: number }[];
};

export function ensureGlobalFlag(flags?: string): string {
	const unique = new Set((flags ?? '').split('').filter(Boolean));
	unique.add('g');
	return Array.from(unique).join('');
}

export function expandReplacement(template: string, match: string, ...args: unknown[]): string {
	const last = args[args.length - 1];
	const hasNamedGroups = typeof last === 'object' && last !== null && !Array.isArray(last);
	const fullString = (hasNamedGroups ? args[args.length - 2] : args[args.length - 1]) as string;
	const offset = (hasNamedGroups ? args[args.length - 3] : args[args.length - 2]) as number;
	const captureEnd = hasNamedGroups ? args.length - 3 : args.length - 2;
	const captures = args.slice(0, captureEnd) as string[];
	const prefix = typeof fullString === 'string' ? fullString.slice(0, Number(offset)) : '';
	const suffix = typeof fullString === 'string' && typeof offset === 'number'
		? fullString.slice(offset + match.length)
		: '';

	const replacer = (_: string, digits: string) => {
		const n = parseInt(digits, 10);
		return n >= 1 && n <= 9 ? (captures[n - 1] ?? '') : '';
	};
	return template
		.replace(/\$\$/g, '\u0000')
		.replace(/\$&/g, match)
		.replace(/\$`/g, prefix)
		.replace(/\$'/g, suffix)
		.replace(/\$(\d+)/g, replacer)
		.replace(/\u0000/g, '$');
}

export function applyRules(text: string, rules: CleanupRule[]): RuleResult {
	let updatedText = text;
	const applied: RuleResult['applied'] = [];

	for (const rule of rules) {
		const regex = new RegExp(rule.pattern, rule.flags);
		const replacement = String(rule.replacement).replace(/\\\$/g, '$');
		let count = 0;
		updatedText = updatedText.replace(regex, (...args) => {
			count += 1;
			const match = args[0];
			return expandReplacement(replacement, match, ...args.slice(1));
		});
		applied.push({ description: rule.description ?? 'Rule', count });
	}

	return { updatedText, applied };
}

export function countTotalRules(groups: RuleGroup[]): number {
	return groups.reduce((sum, g) => sum + g.rules.length, 0);
}

function isValidRule(r: unknown): r is CleanupRule {
	return typeof r === 'object' && r !== null
		&& typeof (r as CleanupRule).pattern === 'string'
		&& typeof (r as CleanupRule).replacement === 'string';
}

function isValidGroup(g: unknown): g is RuleGroup {
	return typeof g === 'object' && g !== null
		&& typeof (g as RuleGroup).name === 'string'
		&& Array.isArray((g as RuleGroup).rules);
}

/**
 * Parses imported JSON into rule groups, supporting multiple formats:
 * - Array of RuleGroup objects
 * - Array of CleanupRule objects (legacy, wrapped in a single group)
 * - Object with `.rules` array (legacy, wrapped in a single group)
 * - Object with `.ruleGroups` array
 */
export function parseImportedGroups(imported: unknown): RuleGroup[] {
	if (Array.isArray(imported)) {
		if (imported.length > 0 && (imported[0] as RuleGroup).rules !== undefined) {
			return imported.filter(isValidGroup);
		}
		const validRules = imported.filter(isValidRule);
		return validRules.length > 0 ? [{ name: 'Imported Rules', rules: validRules }] : [];
	}

	if (typeof imported === 'object' && imported !== null) {
		const obj = imported as Record<string, unknown>;
		if (Array.isArray(obj.ruleGroups)) {
			return obj.ruleGroups.filter(isValidGroup);
		}
		if (Array.isArray(obj.rules)) {
			const validRules = obj.rules.filter(isValidRule);
			return validRules.length > 0 ? [{ name: 'Imported Rules', rules: validRules }] : [];
		}
	}

	return [];
}

export function validateRules(rawRules: CleanupRule[]): { rules: CleanupRule[]; errors: string[] } {
	const errors: string[] = [];
	const rules: CleanupRule[] = [];

	rawRules.forEach((rule, index) => {
		const pattern = rule.pattern;
		const replacement = rule.replacement;
		const flags = rule.flags;
		const description = rule.description ?? `Rule ${index + 1}`;

		if (typeof pattern !== 'string' || typeof replacement !== 'string') {
			errors.push(`Rule ${index + 1} is missing a string pattern or replacement`);
			return;
		}

		const normalizedFlags = ensureGlobalFlag(flags);
		try {
			new RegExp(pattern, normalizedFlags);
		} catch (error) {
			errors.push(`Rule ${index + 1} (${description}) has invalid regex: ${String(error)}`);
			return;
		}

		rules.push({ pattern, replacement, flags: normalizedFlags, description });
	});

	return { rules, errors };
}
