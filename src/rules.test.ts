import { describe, it, expect } from 'vitest';
import { ensureGlobalFlag, expandReplacement, applyRules, validateRules, parseImportedGroups, countTotalRules, CleanupRule } from './rules';

describe('ensureGlobalFlag', () => {
	it('adds g flag when no flags provided', () => {
		expect(ensureGlobalFlag()).toBe('g');
	});

	it('adds g flag to empty string', () => {
		expect(ensureGlobalFlag('')).toBe('g');
	});

	it('keeps existing g flag', () => {
		expect(ensureGlobalFlag('g')).toBe('g');
	});

	it('adds g flag to other flags', () => {
		const result = ensureGlobalFlag('i');
		expect(result).toContain('g');
		expect(result).toContain('i');
	});

	it('deduplicates flags', () => {
		const result = ensureGlobalFlag('ggi');
		expect(result).toBe('gi');
	});

	it('preserves multiple distinct flags', () => {
		const result = ensureGlobalFlag('im');
		expect(result).toContain('i');
		expect(result).toContain('m');
		expect(result).toContain('g');
		expect(result.length).toBe(3);
	});

	it('handles undefined', () => {
		expect(ensureGlobalFlag(undefined)).toBe('g');
	});
});

describe('expandReplacement', () => {
	it('returns template unchanged when no special tokens', () => {
		expect(expandReplacement('hello', 'world', 0, 'world')).toBe('hello');
	});

	it('replaces $& with the matched text', () => {
		expect(expandReplacement('[$&]', 'foo', 0, 'foo bar')).toBe('[foo]');
	});

	it('replaces $1 with first capture group', () => {
		expect(expandReplacement('$1!', 'abc', 'abc', 0, 'abc')).toBe('abc!');
	});

	it('replaces multiple capture groups', () => {
		expect(expandReplacement('$2-$1', 'ab', 'a', 'b', 0, 'ab')).toBe('b-a');
	});

	it('replaces $$ with literal $', () => {
		expect(expandReplacement('$$100', 'match', 0, 'match')).toBe('$100');
	});

	it('replaces $` with prefix before match', () => {
		expect(expandReplacement("$`", 'bar', 4, 'foo bar')).toBe('foo ');
	});

	it("replaces $' with suffix after match", () => {
		expect(expandReplacement("$'", 'foo', 0, 'foo bar')).toBe(' bar');
	});

	it('handles out-of-range capture group references gracefully', () => {
		expect(expandReplacement('$5', 'match', 0, 'match')).toBe('');
	});

	it('handles named groups argument', () => {
		const result = expandReplacement('$1', 'ab', 'a', 0, 'ab', { first: 'a' });
		expect(result).toBe('a');
	});

	it('handles complex replacement with multiple tokens', () => {
		const result = expandReplacement('[$1] = $2', 'x=y', 'x', 'y', 0, 'x=y');
		expect(result).toBe('[x] = y');
	});
});

describe('applyRules', () => {
	it('returns unchanged text when no rules match', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'zzz', replacement: 'aaa', flags: 'g' }
		];
		const result = applyRules('hello world', rules);
		expect(result.updatedText).toBe('hello world');
		expect(result.applied[0].count).toBe(0);
	});

	it('applies a simple replacement', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'world', replacement: 'earth', flags: 'g' }
		];
		const result = applyRules('hello world', rules);
		expect(result.updatedText).toBe('hello earth');
		expect(result.applied[0].count).toBe(1);
	});

	it('applies global replacement to all occurrences', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'o', replacement: '0', flags: 'g' }
		];
		const result = applyRules('foo boo', rules);
		expect(result.updatedText).toBe('f00 b00');
		expect(result.applied[0].count).toBe(4);
	});

	it('applies multiple rules in sequence', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'a', replacement: 'b', flags: 'g' },
			{ pattern: 'b', replacement: 'c', flags: 'g' }
		];
		const result = applyRules('aaa', rules);
		expect(result.updatedText).toBe('ccc');
		expect(result.applied).toHaveLength(2);
	});

	it('uses rule description in results, falling back to "Rule"', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'x', replacement: 'y', flags: 'g', description: 'Replace X' },
			{ pattern: 'z', replacement: 'w', flags: 'g' }
		];
		const result = applyRules('xz', rules);
		expect(result.applied[0].description).toBe('Replace X');
		expect(result.applied[1].description).toBe('Rule');
	});

	it('handles regex special characters in pattern', () => {
		const rules: CleanupRule[] = [
			{ pattern: '\\d+', replacement: 'NUM', flags: 'g' }
		];
		const result = applyRules('item 42 costs 100', rules);
		expect(result.updatedText).toBe('item NUM costs NUM');
	});

	it('supports capture group references in replacement', () => {
		const rules: CleanupRule[] = [
			{ pattern: '(\\w+)=(\\w+)', replacement: '$2=$1', flags: 'g' }
		];
		const result = applyRules('key=value', rules);
		expect(result.updatedText).toBe('value=key');
	});

	it('normalizes escaped dollar signs from JSON config', () => {
		const rules: CleanupRule[] = [
			{ pattern: '(\\w+)', replacement: '\\$1-replaced', flags: 'g' }
		];
		const result = applyRules('word', rules);
		expect(result.updatedText).toBe('word-replaced');
	});

	it('handles case-insensitive flag', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'hello', replacement: 'hi', flags: 'gi' }
		];
		const result = applyRules('Hello HELLO hello', rules);
		expect(result.updatedText).toBe('hi hi hi');
		expect(result.applied[0].count).toBe(3);
	});

	it('handles multiline flag', () => {
		const rules: CleanupRule[] = [
			{ pattern: '^#.*$', replacement: '', flags: 'gm' }
		];
		const result = applyRules('# comment\ncode\n# another', rules);
		expect(result.updatedText).toBe('\ncode\n');
	});

	it('handles empty replacement (deletion)', () => {
		const rules: CleanupRule[] = [
			{ pattern: '\\s+', replacement: '', flags: 'g' }
		];
		const result = applyRules('a b c', rules);
		expect(result.updatedText).toBe('abc');
	});

	it('handles empty input text', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'x', replacement: 'y', flags: 'g' }
		];
		const result = applyRules('', rules);
		expect(result.updatedText).toBe('');
		expect(result.applied[0].count).toBe(0);
	});

	it('handles empty rules array', () => {
		const result = applyRules('hello', []);
		expect(result.updatedText).toBe('hello');
		expect(result.applied).toHaveLength(0);
	});

	it('applies rules that produce intermediate results consumed by later rules', () => {
		const rules: CleanupRule[] = [
			{ pattern: '"timestamp":\\s*"[^"]*"', replacement: '"timestamp": "REDACTED"', flags: 'g', description: 'Redact timestamps' },
			{ pattern: '"id":\\s*\\d+', replacement: '"id": 0', flags: 'g', description: 'Normalize IDs' }
		];
		const input = '{"id": 12345, "timestamp": "2024-01-01T00:00:00Z"}';
		const result = applyRules(input, rules);
		expect(result.updatedText).toBe('{"id": 0, "timestamp": "REDACTED"}');
		expect(result.applied[0].count).toBe(1);
		expect(result.applied[1].count).toBe(1);
	});

	it('handles $$ literal dollar in replacement', () => {
		const rules: CleanupRule[] = [
			{ pattern: 'price', replacement: '$$99', flags: 'g' }
		];
		const result = applyRules('The price is good', rules);
		expect(result.updatedText).toBe('The $99 is good');
	});
});

describe('validateRules', () => {
	it('returns valid rules unchanged (with g flag added)', () => {
		const raw: CleanupRule[] = [
			{ pattern: 'hello', replacement: 'world' }
		];
		const { rules, errors } = validateRules(raw);
		expect(errors).toHaveLength(0);
		expect(rules).toHaveLength(1);
		expect(rules[0].pattern).toBe('hello');
		expect(rules[0].replacement).toBe('world');
		expect(rules[0].flags).toContain('g');
	});

	it('preserves existing flags while adding g', () => {
		const raw: CleanupRule[] = [
			{ pattern: 'test', replacement: 'pass', flags: 'i' }
		];
		const { rules, errors } = validateRules(raw);
		expect(errors).toHaveLength(0);
		expect(rules[0].flags).toContain('g');
		expect(rules[0].flags).toContain('i');
	});

	it('reports error for invalid regex pattern', () => {
		const raw: CleanupRule[] = [
			{ pattern: '[invalid', replacement: 'x' }
		];
		const { rules, errors } = validateRules(raw);
		expect(rules).toHaveLength(0);
		expect(errors).toHaveLength(1);
		expect(errors[0]).toContain('invalid regex');
	});

	it('reports error for missing pattern type', () => {
		const raw = [
			{ pattern: 123, replacement: 'x' }
		] as unknown as CleanupRule[];
		const { rules, errors } = validateRules(raw);
		expect(rules).toHaveLength(0);
		expect(errors).toHaveLength(1);
		expect(errors[0]).toContain('missing a string pattern');
	});

	it('reports error for missing replacement type', () => {
		const raw = [
			{ pattern: 'x', replacement: 123 }
		] as unknown as CleanupRule[];
		const { rules, errors } = validateRules(raw);
		expect(rules).toHaveLength(0);
		expect(errors).toHaveLength(1);
		expect(errors[0]).toContain('missing a string pattern or replacement');
	});

	it('uses description in error messages when available', () => {
		const raw: CleanupRule[] = [
			{ pattern: '(unclosed', replacement: 'x', description: 'Bad Rule' }
		];
		const { errors } = validateRules(raw);
		expect(errors[0]).toContain('Bad Rule');
	});

	it('uses fallback description in error messages', () => {
		const raw: CleanupRule[] = [
			{ pattern: '(unclosed', replacement: 'x' }
		];
		const { errors } = validateRules(raw);
		expect(errors[0]).toContain('Rule 1');
	});

	it('returns empty arrays for empty input', () => {
		const { rules, errors } = validateRules([]);
		expect(rules).toHaveLength(0);
		expect(errors).toHaveLength(0);
	});

	it('filters out invalid rules while keeping valid ones', () => {
		const raw: CleanupRule[] = [
			{ pattern: 'good', replacement: 'nice' },
			{ pattern: '[bad', replacement: 'x' },
			{ pattern: 'also-good', replacement: 'great' }
		];
		const { rules, errors } = validateRules(raw);
		expect(rules).toHaveLength(2);
		expect(errors).toHaveLength(1);
		expect(rules[0].pattern).toBe('good');
		expect(rules[1].pattern).toBe('also-good');
	});

	it('normalizes flags on valid rules', () => {
		const raw: CleanupRule[] = [
			{ pattern: 'a', replacement: 'b', flags: 'im' }
		];
		const { rules } = validateRules(raw);
		expect(rules[0].flags).toContain('g');
		expect(rules[0].flags).toContain('i');
		expect(rules[0].flags).toContain('m');
	});

	it('sets description from rule or generates fallback', () => {
		const raw: CleanupRule[] = [
			{ pattern: 'a', replacement: 'b', description: 'Custom Desc' },
			{ pattern: 'c', replacement: 'd' }
		];
		const { rules } = validateRules(raw);
		expect(rules[0].description).toBe('Custom Desc');
		expect(rules[1].description).toBe('Rule 2');
	});

	it('reports error for invalid regex flags', () => {
		const raw: CleanupRule[] = [
			{ pattern: 'test', replacement: 'x', flags: 'z' }
		];
		const { rules, errors } = validateRules(raw);
		expect(rules).toHaveLength(0);
		expect(errors).toHaveLength(1);
		expect(errors[0]).toContain('invalid regex');
	});
});

describe('countTotalRules', () => {
	it('returns 0 for empty array', () => {
		expect(countTotalRules([])).toBe(0);
	});

	it('sums rules across groups', () => {
		const groups = [
			{ name: 'A', rules: [{ pattern: 'a', replacement: 'b' }] },
			{ name: 'B', rules: [{ pattern: 'c', replacement: 'd' }, { pattern: 'e', replacement: 'f' }] }
		];
		expect(countTotalRules(groups)).toBe(3);
	});

	it('handles groups with no rules', () => {
		const groups = [
			{ name: 'Empty', rules: [] },
			{ name: 'One', rules: [{ pattern: 'x', replacement: 'y' }] }
		];
		expect(countTotalRules(groups)).toBe(1);
	});
});

describe('parseImportedGroups', () => {
	it('parses array of rule groups', () => {
		const input = [
			{ name: 'Group1', rules: [{ pattern: 'a', replacement: 'b' }] },
			{ name: 'Group2', rules: [] }
		];
		const result = parseImportedGroups(input);
		expect(result).toHaveLength(2);
		expect(result[0].name).toBe('Group1');
		expect(result[1].name).toBe('Group2');
	});

	it('parses array of rules (legacy format) into a single group', () => {
		const input = [
			{ pattern: 'a', replacement: 'b' },
			{ pattern: 'c', replacement: 'd' }
		];
		const result = parseImportedGroups(input);
		expect(result).toHaveLength(1);
		expect(result[0].name).toBe('Imported Rules');
		expect(result[0].rules).toHaveLength(2);
	});

	it('parses object with ruleGroups property', () => {
		const input = {
			ruleGroups: [
				{ name: 'G', rules: [{ pattern: 'x', replacement: 'y' }] }
			]
		};
		const result = parseImportedGroups(input);
		expect(result).toHaveLength(1);
		expect(result[0].name).toBe('G');
	});

	it('parses object with rules property (legacy format)', () => {
		const input = {
			rules: [
				{ pattern: 'a', replacement: 'b' }
			]
		};
		const result = parseImportedGroups(input);
		expect(result).toHaveLength(1);
		expect(result[0].name).toBe('Imported Rules');
		expect(result[0].rules).toHaveLength(1);
	});

	it('filters out invalid groups from array', () => {
		const input = [
			{ name: 'Valid', rules: [] },
			{ noName: true, rules: [] },
			{ name: 'AlsoValid', rules: [{ pattern: 'x', replacement: 'y' }] }
		];
		const result = parseImportedGroups(input);
		expect(result).toHaveLength(2);
		expect(result[0].name).toBe('Valid');
		expect(result[1].name).toBe('AlsoValid');
	});

	it('filters out invalid rules from legacy array', () => {
		const input = [
			{ pattern: 'a', replacement: 'b' },
			{ pattern: 'missing-replacement' },
			{ pattern: 'c', replacement: 'd' }
		];
		const result = parseImportedGroups(input);
		expect(result[0].rules).toHaveLength(2);
	});

	it('returns empty array for empty input array', () => {
		expect(parseImportedGroups([])).toEqual([]);
	});

	it('returns empty array for null', () => {
		expect(parseImportedGroups(null)).toEqual([]);
	});

	it('returns empty array for unrecognized object shape', () => {
		expect(parseImportedGroups({ foo: 'bar' })).toEqual([]);
	});

	it('returns empty array for primitive input', () => {
		expect(parseImportedGroups('hello')).toEqual([]);
		expect(parseImportedGroups(42)).toEqual([]);
	});

	it('returns empty array when legacy rules are all invalid', () => {
		const input = [
			{ notAPattern: true },
			{ alsoNot: 'valid' }
		];
		expect(parseImportedGroups(input)).toEqual([]);
	});

	it('returns empty array when object.rules are all invalid', () => {
		const input = {
			rules: [{ notAPattern: true }]
		};
		expect(parseImportedGroups(input)).toEqual([]);
	});
});
