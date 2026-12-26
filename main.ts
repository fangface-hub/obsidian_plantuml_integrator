import {
    acceptCompletion,
    autocompletion,
    completionStatus,
    snippet,
    startCompletion,
    type Completion,
    type CompletionContext,
    type CompletionResult,
    type CompletionSource
} from "@codemirror/autocomplete";
import { EditorState, Prec, StateField, type Extension } from "@codemirror/state";
import { keymap, showPanel, type EditorView, type Panel } from "@codemirror/view";
import {
    App,
    ButtonComponent,
    MarkdownPostProcessorContext,
    MarkdownRenderChild,
    Menu,
    Notice,
    Platform,
    Plugin,
    PluginSettingTab,
    Setting,
    TAbstractFile,
    TFile,
    TFolder,
    TextAreaComponent,
    editorInfoField,
    requestUrl,
    setIcon
} from "obsidian";
import * as plantumlEncoder from "plantuml-encoder";

type RenderMode = "server" | "localJar";
type DiagramAlignment = "left" | "center" | "right";

interface DiagramMetadata {
  dataAlign?: string;
  dataWidth?: string;
  dataMargin?: string;
  dataBackground?: string;
  dataZoom?: string;
  dataTheme?: string;
  dataInteractive?: string;
}

interface PlantumlIntegratorSettings {
  renderMode: RenderMode;
  diagramAlignment: DiagramAlignment;
  serverUrl: string;
  localServerUrl: string;
  localJarPath: string;
  javaCommand: string;
  timeoutMs: number;
  showToolbar: boolean;
}

const DEFAULT_SETTINGS: PlantumlIntegratorSettings = {
  renderMode: "server",
  diagramAlignment: "left",
  serverUrl: "https://kroki.io/plantuml/svg",
  localServerUrl: "http://127.0.0.1:8080/svg",
  localJarPath: "",
  javaCommand: "javaw.exe",
  timeoutMs: 10000,
  showToolbar: true
};

interface ToolbarTemplate {
  icon: string;
  title: string;
  template: string;
}

// Snippet syntax: ${n:placeholder} marks tab stops.
const PLANTUML_TOOLBAR_TEMPLATES: readonly ToolbarTemplate[] = [
  { icon: "file-code-2", title: "Diagram block (@startuml ... @enduml)", template: "@startuml\n${}\n@enduml" },
  { icon: "user-round", title: "Participant", template: "participant ${Name}" },
  { icon: "user", title: "Actor", template: "actor ${Name}" },
  { icon: "message-square", title: "Sequence message (A -> B: message)", template: "${A} -> ${B}: ${message}" },
  { icon: "arrow-right", title: "Solid arrow (->)", template: "->" },
  { icon: "move-right", title: "Dashed arrow (-->)", template: "-->" },
  { icon: "fast-forward", title: "Async arrow (->>)", template: "->>" },
  { icon: "arrow-left-right", title: "Bidirectional arrow (<->)", template: "<->" },
  { icon: "arrow-left", title: "Reverse arrow (<-)", template: "<-" },
  { icon: "git-branch", title: "Dependency relation (..>)", template: "..>" },
  { icon: "git-merge", title: "Inheritance relation (--|>)", template: "--|>" },
  { icon: "git-pull-request", title: "Realization relation (..|>)", template: "..|>" },
  { icon: "boxes", title: "Composition relation (*--)", template: "*--" },
  { icon: "circle-dot", title: "Aggregation relation (o--)", template: "o--" },
  { icon: "minus", title: "Association line (--)", template: "--" },
  { icon: "list-filter", title: "Alt / else block", template: "alt ${condition}\n  ${}\nelse ${other}\n  \nend" },
  { icon: "repeat", title: "Loop block", template: "loop ${condition}\n  ${}\nend" },
  { icon: "table-2", title: "Class", template: "class ${Name} {\n  ${+field: Type}\n  ${+method(): void}\n}" },
  { icon: "square-dashed", title: "Interface", template: "interface ${Name} {\n  ${}\n}" },
  { icon: "list", title: "Enum", template: "enum ${Name} {\n  ${VALUE}\n}" },
  { icon: "component", title: "Component", template: "component [${Name}]" },
  { icon: "package", title: "Package", template: "package ${Name} {\n  ${}\n}" },
  { icon: "target", title: "Use case", template: "usecase \"${Name}\" as ${UC1}" },
  { icon: "circle", title: "State", template: "state ${Name}" },
  { icon: "workflow", title: "Activity step", template: ":${action};" },
  { icon: "git-fork", title: "Activity if / else block", template: "if (${condition}) then (yes)\n  ${}\nelse (no)\n  \nendif" },
  { icon: "sticky-note", title: "Note", template: "note ${right} of ${Name}\n  ${text}\nend note" },
  { icon: "heading", title: "Title", template: "title ${Title}" },
  { icon: "sliders-horizontal", title: "Skinparam", template: "skinparam ${name} ${value}" },
  { icon: "file-input", title: "Include", template: "!include ${path}" },
  { icon: "rectangle-horizontal", title: "Rectangle", template: "rectangle \"${Name}\" as ${Rect1}" },
  { icon: "circle", title: "Circle", template: "circle \"${Name}\" as ${Circle1}" },
  { icon: "cloud", title: "Cloud", template: "cloud \"${Name}\" as ${Cloud1}" },
  { icon: "database", title: "Database", template: "database \"${Name}\" as ${Database1}" },
  { icon: "folder", title: "Folder", template: "folder \"${Name}\" as ${Folder1}" },
  { icon: "square", title: "Frame", template: "frame \"${Name}\" {\n  ${}\n}" },
  { icon: "box", title: "Node", template: "node \"${Name}\" as ${Node1}" },
  { icon: "hexagon", title: "Entity", template: "entity \"${Name}\" as ${Entity1}" },
  { icon: "layers-2", title: "Boundary", template: "boundary \"${Name}\" as ${Boundary1}" },
  { icon: "square-stack", title: "Control", template: "control \"${Name}\" as ${Control1}" }
];

const PLANTUML_COMPLETIONS: readonly Completion[] = [
  "@startuml",
  "@enduml",
  "@startmindmap",
  "@endmindmap",
  "@startjson",
  "@endjson",
  "@startyaml",
  "@endyaml",
  "@startsalt",
  "@endsalt",
  "@startgantt",
  "@endgantt",
  "@startwbs",
  "@endwbs",
  "@startditaa",
  "@endditaa",
  "!include",
  "!include_once",
  "!include_many",
  "!theme",
  "actor",
  "annotation",
  "abstract",
  "boundary",
  "class",
  "cloud",
  "collections",
  "component",
  "control",
  "database",
  "entity",
  "enum",
  "folder",
  "frame",
  "interface",
  "namespace",
  "node",
  "object",
  "package",
  "participant",
  "queue",
  "rectangle",
  "skinparam",
  "stack",
  "title"
].map((label) => ({ label, type: "keyword" }));

const PLANTUML_COMPLETION_PREFIX = /[@!]?[A-Za-z_][A-Za-z0-9_]*$/;
const PLANTUML_COMPLETION_VALID_FOR = /^[@!]?[A-Za-z_][A-Za-z0-9_]*$/;

interface IncludeCacheEntry {
  versionKey: string;
  expandedSource: string;
  dependencies: Set<string>;
  dependencyMtimes: Map<string, number>;
}

interface RenderBinding {
  id: string;
  rootPath: string | null;
  cacheKey: string;
  dependencies: Set<string>;
  render: () => Promise<void>;
}

interface ExpandResult {
  expandedSource: string;
  dependencies: Set<string>;
}

export default class PlantumlIntegratorPlugin extends Plugin {
  settings!: PlantumlIntegratorSettings;
  private editorExtensions: Extension[] = [];
  private includeCache = new Map<string, IncludeCacheEntry>();
  private renderBindings = new Map<string, RenderBinding>();

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerExtensions(["puml"], "markdown");
    this.editorExtensions.push(this.buildPlantumlCompletionExtension());
    this.refreshToolbarExtension();
    this.registerEditorExtension(this.editorExtensions);

    this.registerMarkdownCodeBlockProcessor("plantuml", async (source, el, ctx) => {
      await this.renderPlantumlCodeBlock(source, el, ctx, "plantuml");
    });

    this.registerMarkdownCodeBlockProcessor("puml", async (source, el, ctx) => {
      await this.renderPlantumlCodeBlock(source, el, ctx, "puml");
    });

    this.registerMarkdownPostProcessor(async (el, ctx) => {
      const renderedStandalone = await this.renderStandalonePumlDocument(el, ctx);
      if (renderedStandalone) {
        return;
      }

      await this.renderPumlEmbeds(el, ctx);
    });

    this.registerEvent(
      this.app.vault.on("modify", async (file) => {
        await this.onFileModified(file);
      })
    );

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        this.addNewPumlMenuItem(menu, file);
      })
    );

    this.addSettingTab(new PlantumlIntegratorSettingTab(this.app, this));
  }

  onunload(): void {
    this.renderBindings.clear();
    this.includeCache.clear();
  }

  private buildPlantumlCompletionExtension(): Extension {
    const completionSource: CompletionSource = (context) => this.getPlantumlCompletions(context);

    return [
      EditorState.languageData.of((state, pos) => {
        if (!this.isPlantumlCompletionContext(state, pos)) {
          return [];
        }

        return [{ autocomplete: completionSource }];
      }),
      autocompletion({ activateOnTyping: true }),
      Prec.highest(keymap.of([
        {
          key: "Tab",
          run: (view) => this.completeOrStartPlantumlCompletion(view)
        }
      ]))
    ];
  }

  // Rebuilds the toolbar extension in place and asks Obsidian to reconfigure open editors.
  refreshToolbarExtension(): void {
    this.editorExtensions.length = 1;
    if (this.settings.showToolbar) {
      this.editorExtensions.push(this.buildPlantumlToolbarExtension());
    }
    this.app.workspace.updateOptions();
  }

  private buildPlantumlToolbarExtension(): Extension {
    const activeField = StateField.define<boolean>({
      create: (state) => this.isPlantumlToolbarContext(state),
      update: (value, tr) =>
        tr.docChanged || tr.selection || tr.startState.field(editorInfoField, false) !== tr.state.field(editorInfoField, false)
          ? this.isPlantumlToolbarContext(tr.state)
          : value,
      provide: (field) => showPanel.from(field, (active) => (active ? (view) => this.createToolbarPanel(view) : null))
    });

    return activeField;
  }

  private isPlantumlToolbarContext(state: EditorState): boolean {
    const info = state.field(editorInfoField, false);
    if (info?.file?.extension.toLowerCase() === "puml") {
      return true;
    }

    return this.isInsidePlantumlCodeBlock(state, state.selection.main.head);
  }

  private createToolbarPanel(view: EditorView): Panel {
    const dom = createDiv({ cls: "plantuml-integrator-toolbar" });

    for (const item of PLANTUML_TOOLBAR_TEMPLATES) {
      const button = dom.createEl("button", {
        cls: "plantuml-integrator-toolbar-button",
        attr: { "aria-label": item.title }
      });
      button.type = "button";
      button.title = item.title;
      setIcon(button, item.icon);
      // Keep editor focus and selection when clicking.
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () => {
        const { from, to } = view.state.selection.main;
        snippet(item.template)(view, null, from, to);
        view.focus();
      });
    }

    return { dom, top: true };
  }

  private getPlantumlCompletions(context: CompletionContext): CompletionResult | null {
    if (!this.isPlantumlCompletionContext(context.state, context.pos)) {
      return null;
    }

    const prefix = context.matchBefore(PLANTUML_COMPLETION_PREFIX);
    if (!prefix) {
      return context.explicit
        ? {
          from: context.pos,
          options: PLANTUML_COMPLETIONS,
          validFor: PLANTUML_COMPLETION_VALID_FOR
        }
        : null;
    }

    return {
      from: prefix.from,
      to: prefix.to,
      options: PLANTUML_COMPLETIONS,
      validFor: PLANTUML_COMPLETION_VALID_FOR
    };
  }

  private completeOrStartPlantumlCompletion(view: EditorView): boolean {
    if (completionStatus(view.state) === "active") {
      return acceptCompletion(view);
    }

    const selection = view.state.selection.main;
    if (!selection.empty || !this.isPlantumlCompletionContext(view.state, selection.from)) {
      return false;
    }

    const line = view.state.doc.lineAt(selection.from);
    const prefix = PLANTUML_COMPLETION_PREFIX.exec(line.text.slice(0, selection.from - line.from));
    if (!prefix) {
      return false;
    }

    return startCompletion(view);
  }

  private isPlantumlCompletionContext(state: EditorState, pos: number): boolean {
    const info = state.field(editorInfoField, false);
    if (info?.file?.extension.toLowerCase() === "puml") {
      return true;
    }

    return this.isInsidePlantumlCodeBlock(state, pos);
  }

  private isInsidePlantumlCodeBlock(state: EditorState, pos: number): boolean {
    let lineNumber = state.doc.lineAt(pos).number;

    while (lineNumber >= 1) {
      const line = state.doc.line(lineNumber).text;
      const fence = /^\s*(```+|~~~+)\s*(\S*)/.exec(line);
      if (fence) {
        const language = (fence[2] ?? "").toLowerCase();
        return language === "plantuml" || language === "puml";
      }

      lineNumber -= 1;
    }

    return false;
  }

  private async renderPlantumlCodeBlock(
    source: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext,
    lang: string
  ): Promise<void> {
    const container = el.createDiv({ cls: "plantuml-integrator-container" });
    const rootPath = this.resolveContextPath(ctx.sourcePath);
    const blockKey = `${ctx.sourcePath}::${lang}::${this.simpleHash(source)}`;

    const bindingId = `${blockKey}::${Date.now()}::${Math.random().toString(36).slice(2)}`;

    const render = async (): Promise<void> => {
      try {
        const expandResult = await this.expandPlantumlSource(source, rootPath, blockKey);
        const metadata = this.extractDiagramMetadata(source);
        const svg = await this.renderSvg(expandResult.expandedSource);
        this.renderSvgIntoContainer(container, svg, this.getDiagramAlignment(source, metadata), metadata);

        this.renderBindings.set(bindingId, {
          id: bindingId,
          rootPath,
          cacheKey: blockKey,
          dependencies: expandResult.dependencies,
          render
        });
      } catch (error) {
        this.renderErrorIntoContainer(container, error);
      }
    };

    this.attachContextMenu(container, bindingId);
    await render();

    ctx.addChild(
      new (class extends MarkdownRenderChild {
        plugin: PlantumlIntegratorPlugin;
        id: string;

        constructor(containerEl: HTMLElement, plugin: PlantumlIntegratorPlugin, id: string) {
          super(containerEl);
          this.plugin = plugin;
          this.id = id;
        }

        onunload(): void {
          this.plugin.renderBindings.delete(this.id);
        }
      })(container, this, bindingId)
    );
  }

  private async renderPumlEmbeds(el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void> {
    const embeds = el.querySelectorAll<HTMLElement>(".internal-embed[src$='.puml'], .internal-embed[data-href$='.puml']");

    for (const embed of Array.from(embeds)) {
      const src = embed.getAttribute("src") ?? embed.getAttribute("data-href");
      if (!src) {
        continue;
      }

      const linkPath = src.split("#")[0];
      const file = this.app.metadataCache.getFirstLinkpathDest(linkPath, ctx.sourcePath);
      if (!(file instanceof TFile) || file.extension.toLowerCase() !== "puml") {
        continue;
      }

      embed.empty();
      const container = embed.createDiv({ cls: "plantuml-integrator-container" });

      const cacheKey = `file::${file.path}`;
      const bindingId = `${cacheKey}::${Date.now()}::${Math.random().toString(36).slice(2)}`;

      const render = async (): Promise<void> => {
        try {
          const source = await this.app.vault.cachedRead(file);
          const expandResult = await this.expandPlantumlSource(source, file.path, cacheKey);
          const metadata = this.extractDiagramMetadata(source);
          const svg = await this.renderSvg(expandResult.expandedSource);
          this.renderSvgIntoContainer(container, svg, this.getDiagramAlignment(source, metadata), metadata);

          const deps = new Set(expandResult.dependencies);
          deps.add(file.path);

          this.renderBindings.set(bindingId, {
            id: bindingId,
            rootPath: file.path,
            cacheKey,
            dependencies: deps,
            render
          });
        } catch (error) {
          this.renderErrorIntoContainer(container, error);
        }
      };

      this.attachContextMenu(container, bindingId);
      await render();

      ctx.addChild(
        new (class extends MarkdownRenderChild {
          plugin: PlantumlIntegratorPlugin;
          id: string;

          constructor(containerEl: HTMLElement, plugin: PlantumlIntegratorPlugin, id: string) {
            super(containerEl);
            this.plugin = plugin;
            this.id = id;
          }

          onunload(): void {
            this.plugin.renderBindings.delete(this.id);
          }
        })(container, this, bindingId)
      );
    }
  }

  private async renderStandalonePumlDocument(
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
  ): Promise<boolean> {
    const sourcePath = ctx.sourcePath;
    if (!sourcePath.toLowerCase().endsWith(".puml")) {
      return false;
    }

    const file = this.app.vault.getAbstractFileByPath(sourcePath);
    if (!(file instanceof TFile)) {
      return false;
    }

    const sectionInfo = ctx.getSectionInfo(el);
    if (sectionInfo && sectionInfo.lineStart > 0) {
      el.empty();
      return true;
    }

    el.empty();
    const container = el.createDiv({ cls: "plantuml-integrator-container" });
    const cacheKey = `file::${file.path}`;
    const bindingId = `${cacheKey}::${Date.now()}::${Math.random().toString(36).slice(2)}`;

    const render = async (): Promise<void> => {
      try {
        const source = await this.app.vault.cachedRead(file);
        const expandResult = await this.expandPlantumlSource(source, file.path, cacheKey);
        const metadata = this.extractDiagramMetadata(source);
        const svg = await this.renderSvg(expandResult.expandedSource);
        this.renderSvgIntoContainer(container, svg, this.getDiagramAlignment(source, metadata), metadata);

        const deps = new Set(expandResult.dependencies);
        deps.add(file.path);

        this.renderBindings.set(bindingId, {
          id: bindingId,
          rootPath: file.path,
          cacheKey,
          dependencies: deps,
          render
        });
      } catch (error) {
        this.renderErrorIntoContainer(container, error);
      }
    };

    this.attachContextMenu(container, bindingId);
    await render();

    ctx.addChild(
      new (class extends MarkdownRenderChild {
        plugin: PlantumlIntegratorPlugin;
        id: string;

        constructor(containerEl: HTMLElement, plugin: PlantumlIntegratorPlugin, id: string) {
          super(containerEl);
          this.plugin = plugin;
          this.id = id;
        }

        onunload(): void {
          this.plugin.renderBindings.delete(this.id);
        }
      })(container, this, bindingId)
    );

    return true;
  }

  private async onFileModified(file: TAbstractFile): Promise<void> {
    if (!(file instanceof TFile)) {
      return;
    }

    const changedPath = file.path;

    for (const [cacheKey, cache] of this.includeCache.entries()) {
      if (cache.dependencies.has(changedPath)) {
        this.includeCache.delete(cacheKey);
      }
    }

    const rerenders: Promise<void>[] = [];
    for (const binding of this.renderBindings.values()) {
      if (binding.dependencies.has(changedPath) || binding.rootPath === changedPath) {
        rerenders.push(binding.render());
      }
    }

    await Promise.all(rerenders);
  }

  private addNewPumlMenuItem(menu: Menu, file: TAbstractFile): void {
    menu.addItem((item) => {
      item
        .setTitle("New puml")
        .setIcon("file-plus")
        .setSection("action")
        .onClick(async () => {
          await this.createPumlFileFromMenu(file);
        });
    });
  }

  private async createPumlFileFromMenu(target: TAbstractFile): Promise<void> {
    try {
      const folder = this.getPumlCreationFolder(target);
      const file = await this.app.vault.create(this.getAvailablePumlPath(folder), "@startuml\n\n@enduml\n");
      await this.app.workspace.getLeaf(false).openFile(file);
    } catch (error) {
      new Notice(`Failed to create puml file: ${this.errorToMessage(error)}`);
    }
  }

  private getPumlCreationFolder(target: TAbstractFile): TFolder {
    if (target instanceof TFolder) {
      return target;
    }

    return target.parent ?? this.app.vault.getRoot();
  }

  private getAvailablePumlPath(folder: TFolder): string {
    const folderPath = folder.path;
    const basePath = folderPath ? `${folderPath}/` : "";

    let index = 0;
    while (true) {
      const name = index === 0 ? "Untitled.puml" : `Untitled ${index}.puml`;
      const path = `${basePath}${name}`;
      if (!this.app.vault.getAbstractFileByPath(path)) {
        return path;
      }
      index += 1;
    }
  }

  private resolveContextPath(sourcePath: string): string | null {
    const file = this.app.vault.getAbstractFileByPath(sourcePath);
    if (file instanceof TFile) {
      return file.path;
    }
    return null;
  }

  private async expandPlantumlSource(
    source: string,
    rootPath: string | null,
    cacheKey: string
  ): Promise<ExpandResult> {
    const versionKey = `${rootPath ?? "inline"}::${this.simpleHash(source)}`;
    const cached = this.includeCache.get(cacheKey);
    if (cached && cached.versionKey === versionKey) {
      let allFresh = true;
      for (const [depPath, mtime] of cached.dependencyMtimes.entries()) {
        const currentMtime = this.getFileMtime(depPath);
        if (currentMtime === null || currentMtime !== mtime) {
          allFresh = false;
          break;
        }
      }
      if (allFresh) {
        return {
          expandedSource: cached.expandedSource,
          dependencies: new Set(cached.dependencies)
        };
      }
    }

    const visited = new Set<string>();
    const includeOnceSet = new Set<string>();
    const dependencies = new Set<string>();

    const expandedSource = await this.expandRecursive(source, rootPath, visited, includeOnceSet, dependencies);

    const dependencyMtimes = new Map<string, number>();
    for (const depPath of dependencies) {
      const mtime = this.getFileMtime(depPath);
      if (mtime !== null) {
        dependencyMtimes.set(depPath, mtime);
      }
    }

    this.includeCache.set(cacheKey, {
      versionKey,
      expandedSource,
      dependencies: new Set(dependencies),
      dependencyMtimes
    });

    return { expandedSource, dependencies };
  }

  private async expandRecursive(
    source: string,
    currentPath: string | null,
    visited: Set<string>,
    includeOnceSet: Set<string>,
    dependencies: Set<string>
  ): Promise<string> {
    const includePattern = /^\s*!(include|include_once|include_many)\s+(.+)\s*$/gm;

    let result = "";
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = includePattern.exec(source)) !== null) {
      const whole = match[0];
      const includeType = match[1];
      const includeTargetRaw = match[2]?.trim() ?? "";
      const includeTarget = this.normalizeIncludeTarget(includeTargetRaw);

      result += source.slice(lastIndex, match.index);
      lastIndex = match.index + whole.length;

      if (!includeTarget || includeTarget.startsWith("<")) {
        result += whole;
        continue;
      }

      const resolved = this.resolveIncludePath(includeTarget, currentPath);
      if (!resolved) {
        result += whole;
        continue;
      }

      dependencies.add(resolved);

      if (includeType === "include_once" && includeOnceSet.has(resolved)) {
        continue;
      }
      includeOnceSet.add(resolved);

      if (visited.has(resolved)) {
        result += `\n' Circular include skipped: ${resolved}\n`;
        continue;
      }

      const includeFile = this.app.vault.getAbstractFileByPath(resolved);
      if (!(includeFile instanceof TFile)) {
        result += `\n' Include not found: ${resolved}\n`;
        continue;
      }

      visited.add(resolved);
      try {
        const includeSource = await this.app.vault.cachedRead(includeFile);
        const expandedInclude = await this.expandRecursive(
          includeSource,
          includeFile.path,
          visited,
          includeOnceSet,
          dependencies
        );

        result += `\n' Begin include: ${resolved}\n${expandedInclude}\n' End include: ${resolved}\n`;
      } finally {
        visited.delete(resolved);
      }
    }

    result += source.slice(lastIndex);
    return result;
  }

  private normalizeIncludeTarget(target: string): string {
    const withoutQuotes = target.replace(/^"|"$/g, "").replace(/^'|'$/g, "");
    return withoutQuotes.trim();
  }

  private resolveIncludePath(includeTarget: string, currentPath: string | null): string | null {
    const direct = this.app.vault.getAbstractFileByPath(includeTarget);
    if (direct instanceof TFile) {
      return direct.path;
    }

    if (!currentPath) {
      return null;
    }

    const currentFile = this.app.vault.getAbstractFileByPath(currentPath);
    const parent = currentFile instanceof TFile ? currentFile.parent?.path ?? "" : "";
    const merged = parent ? `${parent}/${includeTarget}` : includeTarget;

    const normalized = merged
      .replace(/\\/g, "/")
      .replace(/\/\.\//g, "/")
      .replace(/\/+/g, "/");

    const file = this.app.vault.getAbstractFileByPath(normalized);
    if (file instanceof TFile) {
      return file.path;
    }

    return null;
  }

  private async renderSvg(source: string): Promise<string> {
    if (this.settings.renderMode === "server") {
      return await this.renderByServer(source);
    }
    return await this.renderByLocalJar(source);
  }

  private async renderByServer(source: string): Promise<string> {
    return await this.renderByServerUrl(this.settings.serverUrl, source);
  }

  private async renderByServerUrl(url: string, source: string): Promise<string> {
    const response = await requestUrl({
      url,
      method: "POST",
      body: source,
      contentType: "text/plain; charset=utf-8"
    });

    if (response.status >= 400) {
      throw new Error(`PlantUML server error: ${response.status}`);
    }

    const svg = response.text;
    if (!svg.trim()) {
      throw new Error("PlantUML server returned an empty response.");
    }

    return svg;
  }

  private async renderByLocalJar(source: string): Promise<string> {
    try {
      const localRenderUrl = this.buildLocalServerRenderUrl(source);
      const response = await requestUrl({
        url: localRenderUrl,
        method: "GET"
      });

      if (response.status >= 400) {
        throw new Error(`Local PlantUML server error: ${response.status}`);
      }

      const svg = response.text;
      if (!svg.trim()) {
        throw new Error("Local PlantUML server returned an empty response.");
      }

      return svg;
    } catch (error) {
      throw error instanceof Error ? error : new Error(String(error));
    }
  }

  private buildLocalServerRenderUrl(source: string): string {
    const base = this.getNormalizedLocalServerUrl();
    const encoder = plantumlEncoder as unknown as { encode: (input: string) => string };
    const encoded = encoder.encode(source);
    return `${base}/${encoded}`;
  }

  private getNormalizedLocalServerUrl(): string {
    const fallback = DEFAULT_SETTINGS.localServerUrl;
    const configured = this.settings.localServerUrl.trim() || fallback;
    const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(configured) ? configured : `http://${configured}`;

    try {
      const parsed = new URL(candidate);
      const pathname = parsed.pathname.replace(/\/+$/, "");
      parsed.pathname = /\/svg$/i.test(pathname) ? pathname : `${pathname || ""}/svg`;
      return parsed.toString().replace(/\/+$/, "");
    } catch {
      const normalizedFallback = fallback.replace(/\/+$/, "");
      return /\/svg$/i.test(normalizedFallback) ? normalizedFallback : `${normalizedFallback}/svg`;
    }
  }

  private getConfiguredLocalServerPort(): number | null {
    const normalizedUrl = this.getNormalizedLocalServerUrl();
    try {
      const parsed = new URL(normalizedUrl);
      if (!parsed.port) {
        return null;
      }

      const port = Number(parsed.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return null;
      }

      return port;
    } catch {
      return null;
    }
  }

  private extractDiagramMetadata(source: string): DiagramMetadata {
    const metadata: DiagramMetadata = {};
    const metaBlockPattern = /\/'([\s\S]*?)'\//gm;
    let blockMatch: RegExpExecArray | null;

    while ((blockMatch = metaBlockPattern.exec(source)) !== null) {
      const block = blockMatch[1] ?? "";
      const lines = block
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

      if (!lines.some((line) => /^@meta$/i.test(line))) {
        continue;
      }

      for (const line of lines) {
        if (/^@meta$/i.test(line)) {
          continue;
        }

        const pair = /^([a-z][a-z0-9-]*)\s*=\s*(.+)$/i.exec(line);
        if (!pair) {
          continue;
        }

        const key = pair[1].toLowerCase();
        const rawValue = pair[2].trim();
        const value = this.stripMetadataQuotes(rawValue);
        if (!value) {
          continue;
        }

        if (key === "data-align") {
          metadata.dataAlign = value;
        } else if (key === "data-width") {
          metadata.dataWidth = value;
        } else if (key === "data-margin") {
          metadata.dataMargin = value;
        } else if (key === "data-background") {
          metadata.dataBackground = value;
        } else if (key === "data-zoom") {
          metadata.dataZoom = value;
        } else if (key === "data-theme") {
          metadata.dataTheme = value;
        } else if (key === "data-interactive") {
          metadata.dataInteractive = value;
        }
      }
    }

    return metadata;
  }

  private stripMetadataQuotes(value: string): string {
    const trimmed = value.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      return trimmed.slice(1, -1).trim();
    }
    return trimmed;
  }

  private normalizeDiagramAlignment(value: string | undefined): DiagramAlignment | null {
    if (!value) {
      return null;
    }

    const normalized = value.trim().toLowerCase();
    if (normalized === "left" || normalized === "center" || normalized === "right") {
      return normalized;
    }

    return null;
  }

  private getDiagramAlignment(source: string, metadata: DiagramMetadata): DiagramAlignment {
    const metadataAlignment = this.normalizeDiagramAlignment(metadata.dataAlign);
    if (metadataAlignment) {
      return metadataAlignment;
    }

    const directive = /^\s*'\s*@?horizontal-align\s*:\s*(left|center|right)\s*$/im.exec(source);
    return directive ? directive[1] as DiagramAlignment : this.settings.diagramAlignment;
  }

  private renderSvgIntoContainer(
    container: HTMLElement,
    svg: string,
    alignment: DiagramAlignment,
    metadata: DiagramMetadata
  ): void {
    container.dataset.plantumlAlign = alignment;
    const parser = new DOMParser();
    const doc = parser.parseFromString(svg, "image/svg+xml");
    const parseError = doc.querySelector("parsererror");
    if (parseError) {
      throw new Error("PlantUML response is not valid SVG.");
    }

    const rootElement = doc.documentElement;
    if (!rootElement || rootElement.tagName.toLowerCase() !== "svg") {
      throw new Error("PlantUML response does not contain an SVG root element.");
    }

    const svgElement = rootElement as unknown as SVGElement;

    this.applyDiagramMetadata(container, svgElement, metadata);

    this.replaceContainerContent(container, svgElement);
  }

  private renderErrorIntoContainer(container: HTMLElement, error: unknown): void {
    const errorElement = createDiv({
      cls: "plantuml-integrator-error",
      text: this.buildRenderErrorMessage(error)
    });

    this.replaceContainerContent(container, errorElement);
  }

  private replaceContainerContent(container: HTMLElement, child: HTMLElement | SVGElement): void {
    const previousHeight = container.offsetHeight;

    if (previousHeight > 0) {
      container.setCssProps({ "--plantuml-preserved-min-height": `${previousHeight}px` });
    }

    container.empty();
    container.appendChild(child);

    if (previousHeight > 0) {
      window.requestAnimationFrame(() => {
        container.setCssProps({ "--plantuml-preserved-min-height": "" });
      });
    }
  }

  private applyDiagramMetadata(container: HTMLElement, svgElement: SVGElement, metadata: DiagramMetadata): void {
    container.setCssProps({
      "--plantuml-container-margin": "",
      "--plantuml-container-background": "",
      "--plantuml-svg-width": "",
      "--plantuml-svg-max-width": "",
      "--plantuml-svg-transform-origin": "",
      "--plantuml-svg-transform": ""
    });

    if (metadata.dataAlign) {
      container.dataset.align = metadata.dataAlign;
    }

    if (metadata.dataWidth) {
      container.dataset.width = metadata.dataWidth;
      if (metadata.dataWidth.toLowerCase() === "original") {
        container.setCssProps({
          "--plantuml-svg-width": "auto",
          "--plantuml-svg-max-width": "none"
        });
      } else {
        this.applySvgWidthOverride(svgElement, metadata.dataWidth);
        container.setCssProps({
          "--plantuml-svg-width": metadata.dataWidth,
          "--plantuml-svg-max-width": "none"
        });
      }
    }

    if (metadata.dataMargin) {
      container.dataset.margin = metadata.dataMargin;
      container.setCssProps({ "--plantuml-container-margin": metadata.dataMargin });
    }

    if (metadata.dataBackground) {
      container.dataset.background = metadata.dataBackground;
      container.setCssProps({ "--plantuml-container-background": metadata.dataBackground });
    }

    if (metadata.dataZoom) {
      container.dataset.zoom = metadata.dataZoom;
      const zoom = Number(metadata.dataZoom);
      if (Number.isFinite(zoom) && zoom > 0) {
        container.setCssProps({
          "--plantuml-svg-transform-origin": "top left",
          "--plantuml-svg-transform": `scale(${zoom})`
        });
      }
    }

    if (metadata.dataTheme) {
      container.dataset.theme = metadata.dataTheme;
    }

    if (metadata.dataInteractive) {
      container.dataset.interactive = metadata.dataInteractive;
    }
  }

  private applySvgWidthOverride(svgElement: SVGElement, width: string): void {
    this.removeSvgRootStyleProperties(svgElement, new Set(["width", "height", "max-width"]));
    svgElement.removeAttribute("height");
    svgElement.setAttribute("width", width);
  }

  private removeSvgRootStyleProperties(svgElement: SVGElement, properties: Set<string>): void {
    const styleText = svgElement.getAttribute("style");
    if (!styleText) {
      return;
    }

    const kept = styleText
      .split(";")
      .map((decl) => decl.trim())
      .filter((decl) => decl.length > 0)
      .filter((decl) => {
        const colonIndex = decl.indexOf(":");
        if (colonIndex < 0) {
          return true;
        }

        const name = decl.slice(0, colonIndex).trim().toLowerCase();
        return !properties.has(name);
      });

    if (kept.length === 0) {
      svgElement.removeAttribute("style");
      return;
    }

    svgElement.setAttribute("style", `${kept.join(";")};`);
  }

  private attachContextMenu(container: HTMLElement, bindingId: string): void {
    container.addEventListener("contextmenu", (evt) => {
      evt.preventDefault();
      evt.stopPropagation();

      const menu = new Menu();
      menu.addItem((item) => {
        item.setTitle("Clear plantuml cache and re-render").onClick(async () => {
          const binding = this.renderBindings.get(bindingId);
          if (!binding) {
            return;
          }

          this.includeCache.delete(binding.cacheKey);
          await binding.render();
          new Notice("Plantuml cache cleared and diagram re-rendered.");
        });
      });

      menu.addItem((item) => {
        item.setTitle("Copy local server start command").onClick(async () => {
          const command = this.getLocalServerStartCommand();

          try {
            await navigator.clipboard.writeText(command);
            new Notice("Local server start command copied.");
          } catch (error) {
            new Notice(`Failed to copy command: ${this.errorToMessage(error)}`);
          }
        });
      });

      menu.addItem((item) => {
        item.setTitle("Copy login startup command").onClick(async () => {
          const command = this.getLoginStartupRegistrationCommand();

          if (!command) {
            new Notice("Login startup command is not available on this platform.");
            return;
          }

          try {
            await navigator.clipboard.writeText(command);
            new Notice("Login startup command copied.");
          } catch (error) {
            new Notice(`Failed to copy command: ${this.errorToMessage(error)}`);
          }
        });
      });

      menu.showAtMouseEvent(evt);
    });
  }

  getLocalServerStartCommand(): string {
    const cmd = this.settings.javaCommand.trim() || "javaw.exe";
    const jarPath = this.settings.localJarPath.trim() || "<path-to-plantuml.jar>";
    const port = this.getConfiguredLocalServerPort();
    const picoWebOption = port ? `-picoweb:${port}` : "-picoweb";
    return `${cmd} -jar "${jarPath}" ${picoWebOption}`;
  }

  private escapeForPowerShellSingleQuotedString(value: string): string {
    return value.replace(/'/g, "''");
  }

  private escapeForShellSingleQuotedString(value: string): string {
    return value.replace(/'/g, `'"'"'`);
  }

  getLocalServerStopCommand(): string | null {
    const jarPath = this.settings.localJarPath.trim() || "<path-to-plantuml.jar>";

    if (Platform.isWin) {
      const escapedJarPath = this.escapeForPowerShellSingleQuotedString(jarPath);
      return `$jarPath = '${escapedJarPath}'; Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^javaw?\\.exe$' -and $_.CommandLine -like ('*' + $jarPath + '*') -and $_.CommandLine -like '*-picoweb*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`;
    }

    if (Platform.isMacOS || Platform.isLinux) {
      const escapedJarPath = this.escapeForShellSingleQuotedString(jarPath);
      return `pkill -f '${escapedJarPath}.*-picoweb'`;
    }

    return null;
  }

  getLoginStartupRegistrationCommand(): string | null {
    const cmd = this.settings.javaCommand.trim() || "javaw.exe";
    const jarPath = this.settings.localJarPath.trim() || "<path-to-plantuml.jar>";
    const port = this.getConfiguredLocalServerPort();
    const picoWebOption = port ? `-picoweb:${port}` : "-picoweb";

    if (Platform.isWin) {
      const escapedCommand = this.escapeForPowerShellSingleQuotedString(cmd);
      const escapedJarPath = this.escapeForPowerShellSingleQuotedString(jarPath);
      const escapedPicoWebOption = this.escapeForPowerShellSingleQuotedString(picoWebOption);
      return `$runKey = 'Registry::HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; New-Item -Path $runKey -Force | Out-Null; $javaCommand = '${escapedCommand}'; $jarPath = '${escapedJarPath}'; $picoWebOption = '${escapedPicoWebOption}'; $javaExe = (Get-Command $javaCommand -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source); if (-not $javaExe) { $javaExe = $javaCommand }; $command = '"' + $javaExe + '" -jar "' + $jarPath + '" ' + $picoWebOption; Set-ItemProperty -Path $runKey -Name 'PlantUML PicoWeb' -Value $command`;
    }

    if (Platform.isMacOS) {
      return "launchctl load ~/Library/LaunchAgents/com.user.plantuml.picoweb.plist";
    }

    if (Platform.isLinux) {
      return "systemctl --user enable --now plantuml-picoweb.service";
    }

    return null;
  }

  getLoginStartupUnregistrationCommand(): string | null {
    if (Platform.isWin) {
      return "$runKey = 'Registry::HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'; Remove-ItemProperty -Path $runKey -Name 'PlantUML PicoWeb' -ErrorAction SilentlyContinue";
    }

    if (Platform.isMacOS) {
      return "launchctl unload ~/Library/LaunchAgents/com.user.plantuml.picoweb.plist";
    }

    if (Platform.isLinux) {
      return "systemctl --user disable --now plantuml-picoweb.service";
    }

    return null;
  }

  getPlatformLabel(): string | null {
    if (Platform.isWin) {
      return "Windows";
    }

    if (Platform.isMacOS) {
      return "macOS";
    }

    if (Platform.isLinux) {
      return "Linux";
    }

    return null;
  }

  private buildRenderErrorMessage(error: unknown): string {
    const message = this.errorToMessage(error);
    if (this.settings.renderMode !== "localJar") {
      return message;
    }

    const command = this.getLocalServerStartCommand();
    const startupCommand = this.getLoginStartupRegistrationCommand();
    const platformLabel = this.getPlatformLabel();
    const lines = [
      message,
      "Tip: Start a local PlantUML server and try again.",
      "Server URL example: http://127.0.0.1:8080/svg",
      `Start command: ${command}`
    ];

    if (startupCommand && platformLabel) {
      lines.push(`Start at login (${platformLabel}): ${startupCommand}`);
      lines.push("See README for the full setup steps.");
    }

    return lines.join("\n");
  }

  private getFileMtime(path: string): number | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) {
      return null;
    }
    return file.stat.mtime;
  }

  private simpleHash(text: string): string {
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) {
      hash = (hash << 5) - hash + text.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(36);
  }

  private errorToMessage(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return String(error);
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<PlantumlIntegratorSettings> | null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(loaded ?? {})
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}

class PlantumlIntegratorSettingTab extends PluginSettingTab {
  plugin: PlantumlIntegratorPlugin;

  constructor(app: App, plugin: PlantumlIntegratorPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions(): never[] {
    return [];
  }

  private normalizeDiagramAlignment(value: string): DiagramAlignment {
    return value === "center" || value === "right" ? value : "left";
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    let localCommandTextArea: TextAreaComponent | null = null;
    let stopCommandTextArea: TextAreaComponent | null = null;
    let startupCommandTextArea: TextAreaComponent | null = null;
    let startupCopyButton: ButtonComponent | null = null;
    let startupUnregisterCommandTextArea: TextAreaComponent | null = null;
    let startupUnregisterCopyButton: ButtonComponent | null = null;
    const platformInfoEl = containerEl.createEl("p");

    const refreshCommandSettings = (): void => {
      const localCommand = this.plugin.getLocalServerStartCommand();
      const stopCommand = this.plugin.getLocalServerStopCommand();
      const startupCommand = this.plugin.getLoginStartupRegistrationCommand();
      const startupUnregisterCommand = this.plugin.getLoginStartupUnregistrationCommand();
      const platformLabel = this.plugin.getPlatformLabel();
      const startupDisplay = startupCommand ?? "Not available on this platform.";
      const stopDisplay = stopCommand ?? "Not available on this platform.";
      const startupUnregisterDisplay = startupUnregisterCommand ?? "Not available on this platform.";

      if (localCommandTextArea) {
        localCommandTextArea.setValue(localCommand);
      }

      if (stopCommandTextArea) {
        stopCommandTextArea.setValue(stopDisplay);
      }

      if (startupCommandTextArea) {
        startupCommandTextArea.setValue(startupDisplay);
      }

      if (startupUnregisterCommandTextArea) {
        startupUnregisterCommandTextArea.setValue(startupUnregisterDisplay);
      }

      if (startupCopyButton) {
        startupCopyButton.setDisabled(!startupCommand);
      }

      if (startupUnregisterCopyButton) {
        startupUnregisterCopyButton.setDisabled(!startupUnregisterCommand);
      }

      platformInfoEl.setText(platformLabel ? `Platform: ${platformLabel}` : "");
    };

    new Setting(containerEl)
      .setName("Editing")
      .setHeading();

    new Setting(containerEl)
      .setName("Show template toolbar")
      .setDesc("Show a toolbar of element templates while editing plantuml code.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.showToolbar)
          .onChange(async (value) => {
            this.plugin.settings.showToolbar = value;
            await this.plugin.saveSettings();
            this.plugin.refreshToolbarExtension();
          });
      });

    new Setting(containerEl)
      .setName("Rendering")
      .setHeading();

    new Setting(containerEl)
      .setName("Render mode")
      .setDesc("Choose where plantuml rendering is processed.")
      .addDropdown((dropdown) => {
        dropdown
          .addOption("server", "Server")
          .addOption("localJar", "Local jar")
          .setValue(this.plugin.settings.renderMode)
          .onChange(async (value: string) => {
            this.plugin.settings.renderMode = value === "localJar" ? "localJar" : "server";
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Default diagram alignment")
      .setDesc("Choose where diagrams are placed inside the rendering area.")
      .addDropdown((dropdown) => {
        dropdown
          .addOption("left", "Left")
          .addOption("center", "Center")
          .addOption("right", "Right")
          .setValue(this.plugin.settings.diagramAlignment)
          .onChange(async (value: string) => {
            this.plugin.settings.diagramAlignment = this.normalizeDiagramAlignment(value);
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Plantuml server URL")
      .setDesc("Used when render mode is server. Kroki endpoint is recommended.")
      .addText((text) => {
        text
          .setPlaceholder("For example: https://kroki.io/plantuml/SVG")
          .setValue(this.plugin.settings.serverUrl)
          .onChange(async (value) => {
            this.plugin.settings.serverUrl = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Local plantuml server URL")
      .setDesc("Used when render mode is local jar. Example: http://127.0.0.1:8080/SVG")
      .addText((text) => {
        text
          .setPlaceholder("For example: http://127.0.0.1:8080/SVG")
          .setValue(this.plugin.settings.localServerUrl)
          .onChange(async (value) => {
            this.plugin.settings.localServerUrl = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Path to the local plantuml jar")
      .setDesc("Used to build the local server start command.")
      .addText((text) => {
        text
          .setPlaceholder("C:/tools/plantuml.jar")
          .setValue(this.plugin.settings.localJarPath)
          .onChange(async (value) => {
            this.plugin.settings.localJarPath = value;
            await this.plugin.saveSettings();
            refreshCommandSettings();
          });
      });

    new Setting(containerEl)
      .setName("Java command")
      .setDesc("Command used to execute java (for example, javaw.exe or full path).")
      .addText((text) => {
        text
          .setPlaceholder("For example: javaw.exe")
          .setValue(this.plugin.settings.javaCommand)
          .onChange(async (value) => {
            this.plugin.settings.javaCommand = value.trim();
            await this.plugin.saveSettings();
            refreshCommandSettings();
          });
      });

    new Setting(containerEl)
      .setName("Process timeout (ms)")
      .setDesc("Timeout for local jar execution.")
      .addText((text) => {
        text
          .setPlaceholder("10000")
          .setValue(String(this.plugin.settings.timeoutMs))
          .onChange(async (value) => {
            const parsed = Number(value);
            this.plugin.settings.timeoutMs = Number.isFinite(parsed) && parsed > 0 ? parsed : 10000;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Commands")
      .setHeading();

    new Setting(containerEl)
      .setName("Local server start command")
      .setDesc("Copy this command to start the local plantuml server.")
      .addTextArea((text) => {
        localCommandTextArea = text;
        text
          .setValue(this.plugin.getLocalServerStartCommand())
          .setDisabled(true);
        text.inputEl.rows = 2;
      })
      .addButton((button) => {
        button.setButtonText("Copy").onClick(async () => {
          const command = this.plugin.getLocalServerStartCommand();
          try {
            await navigator.clipboard.writeText(command);
            new Notice("Local server start command copied.");
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            new Notice(`Failed to copy command: ${message}`);
          }
        });
      });

    new Setting(containerEl)
      .setName("Local server stop command")
      .setDesc("Copy this command to stop the local plantuml server.")
      .addTextArea((text) => {
        stopCommandTextArea = text;
        text
          .setValue(this.plugin.getLocalServerStopCommand() ?? "Not available on this platform.")
          .setDisabled(true);
        text.inputEl.rows = 2;
      })
      .addButton((button) => {
        button
          .setButtonText("Copy")
          .onClick(async () => {
            const stopCommand = this.plugin.getLocalServerStopCommand();
            if (!stopCommand) {
              new Notice("Stop command is not available on this platform.");
              return;
            }

            try {
              await navigator.clipboard.writeText(stopCommand);
              new Notice("Local server stop command copied.");
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              new Notice(`Failed to copy command: ${message}`);
            }
          });
      });

    new Setting(containerEl)
      .setName("Login startup command")
      .setDesc("Displayed command for registering local server startup at login.")
      .addTextArea((text) => {
        startupCommandTextArea = text;
        text
          .setValue(this.plugin.getLoginStartupRegistrationCommand() ?? "Not available on this platform.")
          .setDisabled(true);
        text.inputEl.rows = 3;
      })
      .addButton((button) => {
        startupCopyButton = button;
        button
          .setButtonText("Copy")
          .onClick(async () => {
            const startupCommand = this.plugin.getLoginStartupRegistrationCommand();
            if (!startupCommand) {
              new Notice("Login startup command is not available on this platform.");
              return;
            }

            try {
              await navigator.clipboard.writeText(startupCommand);
              new Notice("Login startup command copied.");
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              new Notice(`Failed to copy command: ${message}`);
            }
          });
      });

    new Setting(containerEl)
      .setName("Login startup unregister command")
      .setDesc("Displayed command for unregistering local server startup at login.")
      .addTextArea((text) => {
        startupUnregisterCommandTextArea = text;
        text
          .setValue(this.plugin.getLoginStartupUnregistrationCommand() ?? "Not available on this platform.")
          .setDisabled(true);
        text.inputEl.rows = 3;
      })
      .addButton((button) => {
        startupUnregisterCopyButton = button;
        button
          .setButtonText("Copy")
          .onClick(async () => {
            const startupUnregisterCommand = this.plugin.getLoginStartupUnregistrationCommand();
            if (!startupUnregisterCommand) {
              new Notice("Login startup unregister command is not available on this platform.");
              return;
            }

            try {
              await navigator.clipboard.writeText(startupUnregisterCommand);
              new Notice("Login startup unregister command copied.");
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              new Notice(`Failed to copy command: ${message}`);
            }
          });
      });

    refreshCommandSettings();
  }
}
