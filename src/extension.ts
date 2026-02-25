import * as vscode from 'vscode';
import { CleanupRule, RuleGroup, applyRules, validateRules, countTotalRules, parseImportedGroups } from './rules';
import { getRulesWebviewContent } from './webview';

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

export function deactivate() {
	channel.dispose();
}

// --- Rules Panel ---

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

	const config = vscode.workspace.getConfiguration('docCleanup');
	const groups = config.get<RuleGroup[]>('ruleGroups', []);
	rulesPanel.webview.postMessage({ type: 'loadGroups', groups });

	rulesPanel.webview.onDidReceiveMessage(
		(message) => handleWebviewMessage(message),
		undefined,
		context.subscriptions
	);

	rulesPanel.onDidDispose(() => {
		rulesPanel = undefined;
	});
}

function groupSummary(groups: RuleGroup[]): string {
	return `${groups.length} group(s) with ${countTotalRules(groups)} rule(s)`;
}

async function handleWebviewMessage(message: { type: string; [key: string]: unknown }) {
	switch (message.type) {
		case 'saveGroups':
			return handleSaveGroups(message.groups as RuleGroup[]);
		case 'testPattern':
			return handleTestPattern(message as { type: string; pattern: string; flags?: string; groupIndex: number; ruleIndex: number });
		case 'importRules':
			return handleImportRules();
		case 'exportRules':
			return handleExportRules(message.groups as RuleGroup[]);
	}
}

async function handleSaveGroups(groups: RuleGroup[]) {
	const config = vscode.workspace.getConfiguration('docCleanup');
	await config.update('ruleGroups', groups, vscode.ConfigurationTarget.Global);
	vscode.window.showInformationMessage(`Doc Cleanup: Saved ${groupSummary(groups)}`);
}

function handleTestPattern(message: { pattern: string; flags?: string; groupIndex: number; ruleIndex: number }) {
	const { pattern, flags, groupIndex, ruleIndex } = message;
	try {
		new RegExp(pattern, flags || 'g');
		rulesPanel?.webview.postMessage({ type: 'patternValid', groupIndex, ruleIndex });
	} catch (e) {
		rulesPanel?.webview.postMessage({ type: 'patternInvalid', groupIndex, ruleIndex, error: String(e) });
	}
}

async function handleImportRules() {
	const fileUri = await vscode.window.showOpenDialog({
		canSelectMany: false,
		filters: { 'JSON': ['json'] },
		title: 'Import Rules from JSON'
	});
	if (!fileUri?.[0]) {
		return;
	}

	try {
		const content = await vscode.workspace.fs.readFile(fileUri[0]);
		const imported = JSON.parse(Buffer.from(content).toString('utf8'));
		const importedGroups = parseImportedGroups(imported);
		rulesPanel?.webview.postMessage({ type: 'importedGroups', groups: importedGroups });
		vscode.window.showInformationMessage(`Doc Cleanup: Imported ${groupSummary(importedGroups)}`);
	} catch (e) {
		vscode.window.showErrorMessage(`Doc Cleanup: Failed to import - ${e}`);
	}
}

async function handleExportRules(groups: RuleGroup[]) {
	const fileUri = await vscode.window.showSaveDialog({
		filters: { 'JSON': ['json'] },
		title: 'Export Rules to JSON',
		defaultUri: vscode.Uri.file('doc-cleanup-rules.json')
	});
	if (!fileUri) {
		return;
	}

	try {
		const content = JSON.stringify({ ruleGroups: groups }, null, 2);
		await vscode.workspace.fs.writeFile(fileUri, Buffer.from(content, 'utf8'));
		vscode.window.showInformationMessage(`Doc Cleanup: Exported ${groupSummary(groups)}`);
	} catch (e) {
		vscode.window.showErrorMessage(`Doc Cleanup: Failed to export - ${e}`);
	}
}

// --- Document Cleanup ---

async function handleCleanup(editor: vscode.TextEditor) {
	channel.appendLine('Processing document...');

	const config = vscode.workspace.getConfiguration('docCleanup');
	const groups = config.get<RuleGroup[]>('ruleGroups', []);

	if (!groups.length || groups.every(g => g.rules.length === 0)) {
		vscode.window.showWarningMessage('Doc Cleanup: Configure rules in settings before running the command.');
		return;
	}

	const groupItems = groups
		.filter(g => g.rules.length > 0)
		.map(g => ({
			label: g.name,
			description: `${g.rules.length} rule(s)`,
			group: g
		}));

	if (groupItems.length === 0) {
		vscode.window.showWarningMessage('Doc Cleanup: No groups with rules found. Configure rules first.');
		return;
	}

	const selected = await pickRuleGroup(groupItems);
	if (!selected) {
		return;
	}

	const { rules, errors } = validateRules(selected.rules);
	channel.appendLine(`Applying "${selected.name}": ${rules.length} rule(s), ${errors.length} error(s)`);

	if (errors.length) {
		vscode.window.showErrorMessage('Doc Cleanup: Some rules are invalid. See output for details.');
		errors.forEach((err) => channel.appendLine(err));
	}

	if (!rules.length) {
		vscode.window.showWarningMessage('Doc Cleanup: No valid rules to apply.');
		return;
	}

	const { summary, changed } = await cleanupEditor(editor, rules);

	channel.appendLine(`--- Doc Cleanup run (${selected.name}) ---`);
	if (changed && summary) {
		channel.appendLine(summary);
		vscode.window.showInformationMessage(`Doc Cleanup [${selected.name}]: ${summary}`);
	} else {
		channel.appendLine('No changes made');
		vscode.window.showInformationMessage(`Doc Cleanup [${selected.name}]: No changes made`);
	}
}

async function pickRuleGroup(
	groupItems: { label: string; description: string; group: RuleGroup }[]
): Promise<{ name: string; rules: CleanupRule[] } | undefined> {
	const quickPickItems: (vscode.QuickPickItem & { group?: RuleGroup; isAll?: boolean })[] = [];

	if (groupItems.length > 1) {
		const totalRules = countTotalRules(groupItems.map(i => i.group));
		quickPickItems.push({
			label: '$(layers) All Groups',
			description: `${totalRules} rule(s) total`,
			isAll: true
		});
		quickPickItems.push({ label: '', kind: vscode.QuickPickItemKind.Separator });
	}
	quickPickItems.push(...groupItems);

	const selected = await vscode.window.showQuickPick(quickPickItems, {
		placeHolder: 'Select rule group to apply',
		title: 'Doc Cleanup'
	});

	if (!selected) {
		return undefined;
	}

	if ('isAll' in selected && selected.isAll) {
		return { name: 'All Groups', rules: groupItems.flatMap(item => item.group.rules) };
	}
	if ('group' in selected && selected.group) {
		return { name: selected.group.name, rules: selected.group.rules };
	}
	return undefined;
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
