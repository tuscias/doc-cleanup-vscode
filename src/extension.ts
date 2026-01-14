import * as vscode from 'vscode';

type CleanupRule = {
	description?: string;
	pattern: string;
	replacement: string;
	flags?: string;
};

type RuleResult = {
	updatedText: string;
	applied: { description: string; count: number }[];
};

const channel = vscode.window.createOutputChannel('Doc Cleanup');
let rulesPanel: vscode.WebviewPanel | undefined;

export function activate(context: vscode.ExtensionContext) {
	channel.appendLine('Doc Cleanup extension activated');

	const cleanupDocument = vscode.commands.registerCommand('docCleanup.cleanupDocument', async () => {
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			vscode.window.showWarningMessage('Doc Cleanup: No active editor to clean.');
			return;
		}
		await handleCleanup(editor);
	});

	const configureRules = vscode.commands.registerCommand('docCleanup.configureRules', () => {
		openRulesPanel(context);
	});

	context.subscriptions.push(cleanupDocument, configureRules, channel);
}

function openRulesPanel(context: vscode.ExtensionContext) {
	if (rulesPanel) {
		rulesPanel.reveal();
		return;
	}

	rulesPanel = vscode.window.createWebviewPanel(
		'docCleanupRules',
		'Doc Cleanup Rules',
		vscode.ViewColumn.One,
		{ enableScripts: true, retainContextWhenHidden: true }
	);

	rulesPanel.webview.html = getRulesWebviewContent();

	// Send current rules to webview
	const config = vscode.workspace.getConfiguration('docCleanup');
	const rules = config.get<CleanupRule[]>('rules', []);
	rulesPanel.webview.postMessage({ type: 'loadRules', rules });

	// Handle messages from webview
	rulesPanel.webview.onDidReceiveMessage(
		async (message) => {
			if (message.type === 'saveRules') {
				const config = vscode.workspace.getConfiguration('docCleanup');
				await config.update('rules', message.rules, vscode.ConfigurationTarget.Global);
				vscode.window.showInformationMessage(`Doc Cleanup: Saved ${message.rules.length} rule(s)`);
			} else if (message.type === 'testPattern') {
				try {
					new RegExp(message.pattern, message.flags || 'g');
					rulesPanel?.webview.postMessage({ type: 'patternValid', index: message.index });
				} catch (e) {
					rulesPanel?.webview.postMessage({ type: 'patternInvalid', index: message.index, error: String(e) });
				}
			} else if (message.type === 'importRules') {
				const fileUri = await vscode.window.showOpenDialog({
					canSelectMany: false,
					filters: { 'JSON': ['json'] },
					title: 'Import Rules from JSON'
				});
				if (fileUri && fileUri[0]) {
					try {
						const content = await vscode.workspace.fs.readFile(fileUri[0]);
						const imported = JSON.parse(Buffer.from(content).toString('utf8'));
						const importedRules = Array.isArray(imported) ? imported : imported.rules;
						if (!Array.isArray(importedRules)) {
							throw new Error('JSON must be an array of rules or an object with a "rules" array');
						}
						const validRules = importedRules.filter((r: unknown) => 
							typeof r === 'object' && r !== null && 
							typeof (r as CleanupRule).pattern === 'string' && 
							typeof (r as CleanupRule).replacement === 'string'
						);
						rulesPanel?.webview.postMessage({ type: 'importedRules', rules: validRules });
						vscode.window.showInformationMessage(`Doc Cleanup: Imported ${validRules.length} rule(s)`);
					} catch (e) {
						vscode.window.showErrorMessage(`Doc Cleanup: Failed to import - ${e}`);
					}
				}
			} else if (message.type === 'exportRules') {
				const fileUri = await vscode.window.showSaveDialog({
					filters: { 'JSON': ['json'] },
					title: 'Export Rules to JSON',
					defaultUri: vscode.Uri.file('doc-cleanup-rules.json')
				});
				if (fileUri) {
					try {
						const content = JSON.stringify(message.rules, null, 2);
						await vscode.workspace.fs.writeFile(fileUri, Buffer.from(content, 'utf8'));
						vscode.window.showInformationMessage(`Doc Cleanup: Exported ${message.rules.length} rule(s)`);
					} catch (e) {
						vscode.window.showErrorMessage(`Doc Cleanup: Failed to export - ${e}`);
					}
				}
			}
		},
		undefined,
		context.subscriptions
	);

	rulesPanel.onDidDispose(() => {
		rulesPanel = undefined;
	});
}

function getRulesWebviewContent(): string {
	return `<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Doc Cleanup Rules</title>
	<style>
		* { box-sizing: border-box; margin: 0; padding: 0; }
		body {
			font-family: var(--vscode-font-family, system-ui, sans-serif);
			font-size: 13px;
			background: var(--vscode-editor-background);
			color: var(--vscode-editor-foreground);
			padding: 12px;
		}
		.header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			margin-bottom: 12px;
			padding-bottom: 8px;
			border-bottom: 1px solid var(--vscode-widget-border);
		}
		h1 {
			font-size: 14px;
			font-weight: 600;
		}
		.actions { display: flex; gap: 6px; }
		button {
			padding: 4px 10px;
			font-size: 12px;
			border-radius: 3px;
			cursor: pointer;
			border: 1px solid var(--vscode-button-border, transparent);
		}
		.btn-primary {
			background: var(--vscode-button-background);
			color: var(--vscode-button-foreground);
		}
		.btn-primary:hover { background: var(--vscode-button-hoverBackground); }
		.btn-secondary {
			background: var(--vscode-button-secondaryBackground);
			color: var(--vscode-button-secondaryForeground);
		}
		.btn-secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
		.btn-icon {
			background: transparent;
			border: none;
			color: var(--vscode-icon-foreground);
			padding: 2px;
			opacity: 0.6;
		}
		.btn-icon:hover { opacity: 1; color: var(--vscode-errorForeground); }
		table {
			width: 100%;
			border-collapse: collapse;
		}
		th {
			text-align: left;
			font-weight: 500;
			font-size: 11px;
			color: var(--vscode-descriptionForeground);
			padding: 4px 6px;
			border-bottom: 1px solid var(--vscode-widget-border);
		}
		td {
			padding: 3px 4px;
			vertical-align: middle;
		}
		tr:hover { background: var(--vscode-list-hoverBackground); }
		input {
			width: 100%;
			background: var(--vscode-input-background);
			color: var(--vscode-input-foreground);
			border: 1px solid var(--vscode-input-border, transparent);
			padding: 3px 6px;
			font-size: 12px;
			font-family: var(--vscode-editor-font-family, monospace);
			border-radius: 2px;
		}
		input:focus {
			outline: 1px solid var(--vscode-focusBorder);
			border-color: transparent;
		}
		input.invalid { border-color: var(--vscode-inputValidation-errorBorder); }
		.col-desc { width: 18%; }
		.col-pattern { width: 38%; }
		.col-replace { width: 32%; }
		.col-flags { width: 8%; }
		.col-del { width: 4%; text-align: center; }
		.empty {
			text-align: center;
			padding: 24px;
			color: var(--vscode-descriptionForeground);
		}
		.error-msg {
			color: var(--vscode-errorForeground);
			font-size: 11px;
			margin-top: 2px;
		}
	</style>
</head>
<body>
	<div class="header">
		<h1>Cleanup Rules</h1>
		<div class="actions">
			<button class="btn-secondary" onclick="importRules()">Import</button>
			<button class="btn-secondary" onclick="exportRules()">Export</button>
			<button class="btn-primary" onclick="addRule()">+ Add</button>
			<button class="btn-secondary" onclick="saveRules()">Save</button>
		</div>
	</div>
	<div id="rules-container"></div>

	<script>
		const vscode = acquireVsCodeApi();
		let rules = [];

		window.addEventListener('message', event => {
			const message = event.data;
			if (message.type === 'loadRules') {
				rules = message.rules || [];
				renderRules();
			} else if (message.type === 'importedRules') {
				rules = [...rules, ...message.rules];
				renderRules();
			} else if (message.type === 'patternValid') {
				const input = document.querySelector(\`[data-index="\${message.index}"][data-field="pattern"]\`);
				if (input) {
					input.classList.remove('invalid');
					const row = input.closest('tr');
					const errorEl = row?.querySelector('.error-msg');
					if (errorEl) errorEl.remove();
				}
			} else if (message.type === 'patternInvalid') {
				const input = document.querySelector(\`[data-index="\${message.index}"][data-field="pattern"]\`);
				if (input) {
					input.classList.add('invalid');
					const td = input.closest('td');
					let errorEl = td?.querySelector('.error-msg');
					if (!errorEl) {
						errorEl = document.createElement('div');
						errorEl.className = 'error-msg';
						td.appendChild(errorEl);
					}
					errorEl.textContent = message.error.replace('SyntaxError: ', '');
				}
			}
		});

		function importRules() {
			vscode.postMessage({ type: 'importRules' });
		}

		function exportRules() {
			vscode.postMessage({ type: 'exportRules', rules });
		}

		function renderRules() {
			const container = document.getElementById('rules-container');
			if (rules.length === 0) {
				container.innerHTML = '<div class="empty">No rules. Click + Add to create one.</div>';
				return;
			}
			
			container.innerHTML = \`
				<table>
					<thead>
						<tr>
							<th class="col-desc">Description</th>
							<th class="col-pattern">Pattern</th>
							<th class="col-replace">Replacement</th>
							<th class="col-flags">Flags</th>
							<th class="col-del"></th>
						</tr>
					</thead>
					<tbody>
						\${rules.map((rule, index) => \`
							<tr>
								<td><input type="text" value="\${escapeHtml(rule.description || '')}" placeholder="Name" data-index="\${index}" data-field="description" onchange="updateRule(\${index}, 'description', this.value)"></td>
								<td><input type="text" value="\${escapeHtml(rule.pattern || '')}" placeholder="regex pattern" data-index="\${index}" data-field="pattern" onchange="updateRule(\${index}, 'pattern', this.value)" oninput="testPattern(\${index}, this.value)"></td>
								<td><input type="text" value="\${escapeHtml(rule.replacement || '')}" placeholder="replacement" data-index="\${index}" data-field="replacement" onchange="updateRule(\${index}, 'replacement', this.value)"></td>
								<td><input type="text" value="\${escapeHtml(rule.flags || '')}" placeholder="g" data-index="\${index}" data-field="flags" onchange="updateRule(\${index}, 'flags', this.value)"></td>
								<td><button class="btn-icon" onclick="deleteRule(\${index})" title="Delete">✕</button></td>
							</tr>
						\`).join('')}
					</tbody>
				</table>
			\`;
		}

		function escapeHtml(str) {
			return str.replace(/&/g, '&amp;')
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;')
				.replace(/"/g, '&quot;');
		}

		function addRule() {
			rules.push({ description: '', pattern: '', replacement: '', flags: '' });
			renderRules();
		}

		function deleteRule(index) {
			rules.splice(index, 1);
			renderRules();
		}

		function updateRule(index, field, value) {
			rules[index][field] = value;
		}

		function testPattern(index, pattern) {
			const flagsInput = document.querySelector(\`[data-index="\${index}"][data-field="flags"]\`);
			const flags = flagsInput ? flagsInput.value : '';
			vscode.postMessage({ type: 'testPattern', index, pattern, flags });
		}

		function saveRules() {
			// Filter out empty rules
			const validRules = rules.filter(r => r.pattern && r.replacement);
			vscode.postMessage({ type: 'saveRules', rules: validRules });
		}
	</script>
</body>
</html>`;
}

export function deactivate() {
	channel.dispose();
}

async function handleCleanup(editor: vscode.TextEditor) {
	channel.appendLine('Processing document...');

	const { rules, errors } = loadRules();
	channel.appendLine(`Loaded ${rules.length} rule(s), ${errors.length} error(s)`);

	if (!rules.length) {
		vscode.window.showWarningMessage('Doc Cleanup: Configure rules in settings before running the command.');
		return;
	}
	if (errors.length) {
		vscode.window.showErrorMessage('Doc Cleanup: Some rules are invalid. See output for details.');
		errors.forEach((err) => channel.appendLine(err));
	}

	const { summary, changed } = await cleanupEditor(editor, rules);

	channel.appendLine('--- Doc Cleanup run ---');
	if (changed && summary) {
		channel.appendLine(summary);
		vscode.window.showInformationMessage(`Doc Cleanup: ${summary}`);
	} else {
		channel.appendLine('No changes made');
		vscode.window.showInformationMessage('Doc Cleanup: No changes made');
	}
}

function loadRules(): { rules: CleanupRule[]; errors: string[] } {
	const config = vscode.workspace.getConfiguration('docCleanup');
	const raw = config.get<unknown>('rules', []);
	const errors: string[] = [];
	const rules: CleanupRule[] = [];

	if (!Array.isArray(raw)) {
		return { rules: [], errors: ['docCleanup.rules must be an array'] };
	}

	raw.forEach((rule, index) => {
		if (typeof rule !== 'object' || rule === null) {
			errors.push(`Rule ${index + 1} is not an object`);
			return;
		}

		const pattern = (rule as CleanupRule).pattern;
		const replacement = (rule as CleanupRule).replacement;
		const flags = (rule as CleanupRule).flags;
		const description = (rule as CleanupRule).description ?? `Rule ${index + 1}`;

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

function ensureGlobalFlag(flags?: string): string {
	const unique = new Set((flags ?? '').split('').filter(Boolean));
	unique.add('g');
	return Array.from(unique).join('');
}

async function cleanupEditor(editor: vscode.TextEditor, rules: CleanupRule[]) {
	const document = editor.document;
	const entireRange = new vscode.Range(
		document.positionAt(0),
		document.positionAt(document.getText().length),
	);

	const { updatedText, applied } = applyRules(document.getText(), rules);
	const changed = updatedText !== document.getText();

	if (changed) {
		await editor.edit((editBuilder) => {
			editBuilder.replace(entireRange, updatedText);
		});
	}

	const summary = applied
		.map((rule) => `${rule.description}: ${rule.count}`)
		.join(', ');

	return { changed, summary };
}

function applyRules(text: string, rules: CleanupRule[]): RuleResult {
	let updatedText = text;
	const applied: RuleResult['applied'] = [];

	for (const rule of rules) {
		const regex = new RegExp(rule.pattern, rule.flags);
		let count = 0;
		updatedText = updatedText.replace(regex, (...args) => {
			// The last argument is the whole string, so the match count is before that.
			if (args.length > 0) {
				count += 1;
			}
			return rule.replacement;
		});
		applied.push({ description: rule.description ?? 'Rule', count });
	}

	return { updatedText, applied };
}

