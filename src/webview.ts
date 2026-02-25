export function getRulesWebviewContent(): string {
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
			padding: 0;
			height: 100vh;
			display: flex;
			flex-direction: column;
		}
		.header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			padding: 12px 16px;
			background: var(--vscode-sideBar-background);
			border-bottom: 1px solid var(--vscode-panel-border);
		}
		h1 {
			font-size: 14px;
			font-weight: 600;
			letter-spacing: 0.02em;
		}
		.actions { display: flex; gap: 8px; }
		button {
			padding: 5px 12px;
			font-size: 12px;
			border-radius: 4px;
			cursor: pointer;
			border: 1px solid var(--vscode-button-border, transparent);
			transition: all 0.15s ease;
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
			padding: 4px;
			opacity: 0.6;
			border-radius: 3px;
		}
		.btn-icon:hover { opacity: 1; background: var(--vscode-toolbar-hoverBackground); }
		.btn-icon.delete:hover { color: var(--vscode-errorForeground); }

		.tabs-container {
			display: flex;
			flex-direction: column;
			flex: 1;
			overflow: hidden;
		}
		.tabs-header {
			display: flex;
			align-items: center;
			background: var(--vscode-editorGroupHeader-tabsBackground);
			border-bottom: 1px solid var(--vscode-panel-border);
			min-height: 36px;
			padding: 0 8px;
			gap: 2px;
			overflow-x: auto;
		}
		.tabs-header::-webkit-scrollbar { height: 3px; }
		.tabs-header::-webkit-scrollbar-thumb { background: var(--vscode-scrollbarSlider-background); border-radius: 3px; }
		.tab {
			display: flex;
			align-items: center;
			gap: 6px;
			padding: 6px 12px;
			background: transparent;
			border: none;
			border-bottom: 2px solid transparent;
			color: var(--vscode-tab-inactiveForeground);
			cursor: pointer;
			font-size: 12px;
			white-space: nowrap;
			transition: all 0.1s ease;
		}
		.tab:hover {
			color: var(--vscode-tab-activeForeground);
			background: var(--vscode-tab-hoverBackground);
		}
		.tab.active {
			color: var(--vscode-tab-activeForeground);
			border-bottom-color: var(--vscode-focusBorder);
			background: var(--vscode-tab-activeBackground);
		}
		.tab .count {
			font-size: 10px;
			padding: 1px 5px;
			border-radius: 8px;
			background: var(--vscode-badge-background);
			color: var(--vscode-badge-foreground);
		}
		.tab .close-tab {
			opacity: 0;
			padding: 2px;
			margin: -2px;
			margin-left: 2px;
			border-radius: 3px;
		}
		.tab:hover .close-tab { opacity: 0.6; }
		.tab .close-tab:hover { opacity: 1; background: var(--vscode-toolbar-hoverBackground); }
		.add-tab-btn {
			padding: 4px 8px;
			margin-left: 4px;
			background: transparent;
			border: 1px dashed var(--vscode-panel-border);
			color: var(--vscode-descriptionForeground);
			border-radius: 4px;
		}
		.add-tab-btn:hover {
			border-color: var(--vscode-focusBorder);
			color: var(--vscode-foreground);
			background: var(--vscode-list-hoverBackground);
		}

		.tab-content {
			flex: 1;
			overflow: auto;
			padding: 16px;
		}
		.tab-panel { display: none; }
		.tab-panel.active { display: block; }

		.group-header {
			display: flex;
			align-items: center;
			gap: 12px;
			margin-bottom: 16px;
			padding-bottom: 12px;
			border-bottom: 1px solid var(--vscode-panel-border);
		}
		.group-name-input {
			font-size: 16px;
			font-weight: 500;
			background: transparent;
			border: none;
			color: var(--vscode-foreground);
			padding: 4px 0;
			flex: 1;
			min-width: 200px;
		}
		.group-name-input:focus {
			outline: none;
			border-bottom: 1px solid var(--vscode-focusBorder);
		}
		.group-name-input::placeholder {
			color: var(--vscode-input-placeholderForeground);
		}

		table {
			width: 100%;
			border-collapse: collapse;
		}
		th {
			text-align: left;
			font-weight: 500;
			font-size: 11px;
			text-transform: uppercase;
			letter-spacing: 0.05em;
			color: var(--vscode-descriptionForeground);
			padding: 8px 8px;
			border-bottom: 1px solid var(--vscode-panel-border);
		}
		td {
			padding: 6px 6px;
			vertical-align: middle;
		}
		tr { border-bottom: 1px solid var(--vscode-panel-border); }
		tr:last-child { border-bottom: none; }
		tr:hover { background: var(--vscode-list-hoverBackground); }
		input[type="text"] {
			width: 100%;
			background: var(--vscode-input-background);
			color: var(--vscode-input-foreground);
			border: 1px solid transparent;
			padding: 6px 10px;
			font-size: 12px;
			font-family: var(--vscode-editor-font-family, monospace);
			border-radius: 4px;
			transition: border-color 0.15s ease;
		}
		input[type="text"]:hover {
			border-color: var(--vscode-input-border, var(--vscode-panel-border));
		}
		input[type="text"]:focus {
			outline: none;
			border-color: var(--vscode-focusBorder);
		}
		input.invalid { border-color: var(--vscode-inputValidation-errorBorder) !important; }
		.col-desc { width: 18%; }
		.col-pattern { width: 38%; }
		.col-replace { width: 32%; }
		.col-flags { width: 8%; }
		.col-del { width: 4%; text-align: center; }
		.empty {
			text-align: center;
			padding: 48px 24px;
			color: var(--vscode-descriptionForeground);
		}
		.empty-icon {
			font-size: 32px;
			margin-bottom: 12px;
			opacity: 0.5;
		}
		.error-msg {
			color: var(--vscode-errorForeground);
			font-size: 11px;
			margin-top: 4px;
			padding-left: 2px;
		}
		.no-groups {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			height: 100%;
			color: var(--vscode-descriptionForeground);
			text-align: center;
			padding: 48px;
		}
		.no-groups-icon {
			font-size: 48px;
			margin-bottom: 16px;
			opacity: 0.4;
		}
		.no-groups h2 {
			font-size: 16px;
			font-weight: 500;
			margin-bottom: 8px;
			color: var(--vscode-foreground);
		}
		.no-groups p {
			margin-bottom: 16px;
			max-width: 300px;
		}
		.add-rule-row {
			margin-top: 12px;
		}
		.add-rule-btn {
			width: 100%;
			padding: 10px;
			background: transparent;
			border: 1px dashed var(--vscode-panel-border);
			color: var(--vscode-descriptionForeground);
			border-radius: 4px;
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 6px;
		}
		.add-rule-btn:hover {
			border-color: var(--vscode-focusBorder);
			color: var(--vscode-foreground);
			background: var(--vscode-list-hoverBackground);
		}
	</style>
</head>
<body>
	<div class="header">
		<h1>Doc Cleanup Rules</h1>
		<div class="actions">
			<button class="btn-secondary" onclick="importRules()">Import</button>
			<button class="btn-secondary" onclick="exportRules()">Export</button>
			<button class="btn-primary" onclick="saveGroups()">Save All</button>
		</div>
	</div>
	<div class="tabs-container">
		<div class="tabs-header" id="tabs-header"></div>
		<div class="tab-content" id="tab-content"></div>
	</div>

	<script>
		const vscode = acquireVsCodeApi();
		let groups = [];
		let activeGroupIndex = 0;

		window.addEventListener('message', event => {
			const message = event.data;
			if (message.type === 'loadGroups') {
				groups = message.groups || [];
				if (groups.length === 0) {
					groups = [{ name: 'Default', rules: [] }];
				}
				activeGroupIndex = 0;
				renderAll();
			} else if (message.type === 'importedGroups') {
				groups = [...groups, ...message.groups];
				activeGroupIndex = groups.length - message.groups.length;
				renderAll();
			} else if (message.type === 'patternValid') {
				const input = document.querySelector(\`[data-group="\${message.groupIndex}"][data-rule="\${message.ruleIndex}"][data-field="pattern"]\`);
				if (input) {
					input.classList.remove('invalid');
					const row = input.closest('tr');
					const errorEl = row?.querySelector('.error-msg');
					if (errorEl) errorEl.remove();
				}
			} else if (message.type === 'patternInvalid') {
				const input = document.querySelector(\`[data-group="\${message.groupIndex}"][data-rule="\${message.ruleIndex}"][data-field="pattern"]\`);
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
			vscode.postMessage({ type: 'exportRules', groups });
		}

		function renderAll() {
			renderTabs();
			renderTabContent();
		}

		function renderTabs() {
			const tabsHeader = document.getElementById('tabs-header');
			if (groups.length === 0) {
				tabsHeader.innerHTML = '';
				return;
			}

			tabsHeader.innerHTML = groups.map((group, index) => \`
				<button class="tab \${index === activeGroupIndex ? 'active' : ''}" onclick="selectGroup(\${index})">
					<span class="tab-name">\${escapeHtml(group.name || 'Unnamed')}</span>
					<span class="count">\${group.rules.length}</span>
					\${groups.length > 1 ? \`<span class="close-tab btn-icon" onclick="event.stopPropagation(); deleteGroup(\${index})" title="Delete group">✕</span>\` : ''}
				</button>
			\`).join('') + \`
				<button class="add-tab-btn" onclick="addGroup()">+ Add Group</button>
			\`;
		}

		function renderTabContent() {
			const content = document.getElementById('tab-content');

			if (groups.length === 0) {
				content.innerHTML = \`
					<div class="no-groups">
						<div class="no-groups-icon">📁</div>
						<h2>No Rule Groups</h2>
						<p>Create a group to organize your cleanup rules for different file types.</p>
						<button class="btn-primary" onclick="addGroup()">+ Create First Group</button>
					</div>
				\`;
				return;
			}

			content.innerHTML = groups.map((group, groupIndex) => \`
				<div class="tab-panel \${groupIndex === activeGroupIndex ? 'active' : ''}" data-group-panel="\${groupIndex}">
					<div class="group-header">
						<input type="text" class="group-name-input" value="\${escapeHtml(group.name)}"
							placeholder="Group name..."
							onchange="updateGroupName(\${groupIndex}, this.value)"
							onfocus="this.select()">
					</div>
					\${group.rules.length === 0 ? \`
						<div class="empty">
							<div class="empty-icon">📝</div>
							<div>No rules in this group yet.</div>
							<button class="btn-secondary" style="margin-top: 12px;" onclick="addRule(\${groupIndex})">+ Add First Rule</button>
						</div>
					\` : \`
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
								\${group.rules.map((rule, ruleIndex) => \`
									<tr>
										<td><input type="text" value="\${escapeHtml(rule.description || '')}" placeholder="Name" data-group="\${groupIndex}" data-rule="\${ruleIndex}" data-field="description" onchange="updateRule(\${groupIndex}, \${ruleIndex}, 'description', this.value)"></td>
										<td><input type="text" value="\${escapeHtml(rule.pattern || '')}" placeholder="Regex pattern" data-group="\${groupIndex}" data-rule="\${ruleIndex}" data-field="pattern" onchange="updateRule(\${groupIndex}, \${ruleIndex}, 'pattern', this.value)" oninput="testPattern(\${groupIndex}, \${ruleIndex}, this.value)"></td>
										<td><input type="text" value="\${escapeHtml(rule.replacement || '')}" placeholder="Replacement text" data-group="\${groupIndex}" data-rule="\${ruleIndex}" data-field="replacement" onchange="updateRule(\${groupIndex}, \${ruleIndex}, 'replacement', this.value)"></td>
										<td><input type="text" value="\${escapeHtml(rule.flags || '')}" placeholder="g" data-group="\${groupIndex}" data-rule="\${ruleIndex}" data-field="flags" onchange="updateRule(\${groupIndex}, \${ruleIndex}, 'flags', this.value)"></td>
										<td><button class="btn-icon delete" onclick="deleteRule(\${groupIndex}, \${ruleIndex})" title="Delete">✕</button></td>
									</tr>
								\`).join('')}
							</tbody>
						</table>
						<div class="add-rule-row">
							<button class="add-rule-btn" onclick="addRule(\${groupIndex})">+ Add Rule</button>
						</div>
					\`}
				</div>
			\`).join('');
		}

		function escapeHtml(str) {
			return String(str).replace(/&/g, '&amp;')
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;')
				.replace(/"/g, '&quot;');
		}

		function selectGroup(index) {
			activeGroupIndex = index;
			renderAll();
		}

		function addGroup() {
			const name = \`Group \${groups.length + 1}\`;
			groups.push({ name, rules: [] });
			activeGroupIndex = groups.length - 1;
			renderAll();
		}

		function deleteGroup(index) {
			if (groups.length <= 1) return;
			groups.splice(index, 1);
			if (activeGroupIndex >= groups.length) {
				activeGroupIndex = groups.length - 1;
			}
			renderAll();
		}

		function updateGroupName(groupIndex, name) {
			groups[groupIndex].name = name;
			renderTabs();
		}

		function addRule(groupIndex) {
			groups[groupIndex].rules.push({ description: '', pattern: '', replacement: '', flags: '' });
			renderAll();
		}

		function deleteRule(groupIndex, ruleIndex) {
			groups[groupIndex].rules.splice(ruleIndex, 1);
			renderAll();
		}

		function updateRule(groupIndex, ruleIndex, field, value) {
			groups[groupIndex].rules[ruleIndex][field] = value;
		}

		function testPattern(groupIndex, ruleIndex, pattern) {
			const flagsInput = document.querySelector(\`[data-group="\${groupIndex}"][data-rule="\${ruleIndex}"][data-field="flags"]\`);
			const flags = flagsInput ? flagsInput.value : '';
			vscode.postMessage({ type: 'testPattern', groupIndex, ruleIndex, pattern, flags });
		}

		function saveGroups() {
			const cleanedGroups = groups.map(g => ({
				name: g.name || 'Unnamed',
				rules: g.rules.filter(r => r.pattern && r.replacement)
			}));
			vscode.postMessage({ type: 'saveGroups', groups: cleanedGroups });
		}
	</script>
</body>
</html>`;
}
