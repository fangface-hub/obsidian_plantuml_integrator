# PlantUML Integrator

Render [PlantUML](https://plantuml.com/) diagrams directly in Obsidian from `plantuml` / `puml` code blocks and embedded `.puml` files. Diagrams are cached, and they re-render automatically when an included file changes.

Requires Obsidian 1.5.0 or later. Works on desktop and mobile (local jar mode needs a PlantUML server reachable from your device).

## Installation

1. Open **Settings → Community plugins** and turn off Restricted mode.
1. Click **Browse**, search for **PlantUML Integrator**, then click **Install**.
1. Click **Enable**.

![PlantUML Integrator enabled in Community plugins](docs/images/install.png)

## Usage

### Render a code block

Write PlantUML in a `plantuml` or `puml` code block and switch to reading view or Live Preview.

````markdown
```plantuml
@startuml
Alice -> Bob: Hello
@enduml
```
````

![Code block rendering](docs/images/code-block.png)

### Template toolbar

While the cursor is inside a `plantuml` code block in the editor, a toolbar of element templates (participant, actor, message, note, and more) is shown. Click a button to insert that template. It can be turned off in the settings.

![Template toolbar](docs/images/toolbar.png)

### Embed a `.puml` file

Embed a file with `![[diagram.puml]]`. Files pulled in with `!include` are tracked, and the diagram re-renders when they change.

### Right-click menu

Right-click a rendered diagram to:

- Clear the cache and re-render only that diagram.
- Copy the local server start command.
- Copy the login startup command.

![Right-click menu](docs/images/context-menu.png)

### Per-diagram alignment and style

Add a comment to override the alignment of one diagram:

```plantuml
' horizontal-align: center
@startuml
Alice -> Bob: Hello
@enduml
```

Or use an `@meta` block comment with `data-*` keys:

```plantuml
/'
   @meta
   data-align="center"
   data-width="80%"
'/
@startuml
Alice -> Bob: Hello
@enduml
```

| Metadata | Meaning | Example |
| --- | --- | --- |
| `data-align` | Horizontal alignment (takes precedence over `horizontal-align`). | `"left"`, `"center"`, `"right"` |
| `data-width` | Diagram width. `"original"` keeps the original size. | `"80%"`, `"600px"` |
| `data-margin` | Outer margin of the diagram container. | `"12px"` |
| `data-background` | Background color of the container. | `"#fff"` |
| `data-zoom` | Zoom scale. | `"1.2"` |
| `data-interactive` | Adds a `data-interactive` attribute. | `"true"` |
| `data-theme` | Adds a `data-theme` attribute. | `"dark"` |

## Render modes

- **Server (default):** sends the source to a PlantUML-compatible HTTP endpoint such as [kroki.io](https://kroki.io). Your diagram source is sent to that server.
- **Local jar:** sends requests to a local PlantUML PicoWeb server that you start yourself (`java -jar plantuml.jar -picoweb`). Obsidian plugins cannot spawn processes, so the plugin only talks to the running server. Copy the ready-made start, stop, and login startup commands from the settings.

If rendering fails in local jar mode, the error message shows the same **Local server start command** and **Login startup command** as the settings.

![Render error in local jar mode](docs/images/render-error.png)

## Settings

Open **Settings → PlantUML Integrator**.

![Settings](docs/images/settings.png)

![Command settings](docs/images/settings-commands.png)

| Setting | Description | Default |
| --- | --- | --- |
| Render mode | Server or Local jar. | `Server` |
| Default diagram alignment | Alignment of rendered diagrams. | `Left` |
| Plantuml server URL | Endpoint used in server mode. | `https://kroki.io/plantuml/svg` |
| Local plantuml server URL | Endpoint used in local jar mode. | `http://127.0.0.1:8080/svg` |
| Path to the local plantuml jar | Used to build the start command. | *(empty)* |
| Java command | Command used to run java. | `javaw.exe` |
| Process timeout (ms) | Request timeout. | `10000` |
| Local server start / stop command | Copyable commands for the local server. | Auto-generated |
| Login startup / unregister command | Copyable commands to register or remove startup at login. | Auto-generated |

## Privacy and permissions

- In server mode, diagram source is sent to the configured server.
- The clipboard is written only when you click a **Copy** button or a copy menu item.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for build, lint, and release instructions.

## License

See [LICENSE](LICENSE).
