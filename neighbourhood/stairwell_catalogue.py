"""Add a part inspector to the private architectural comparison."""

from pathlib import Path


def source(extension):
    return Path(__file__).with_suffix("." + extension).read_text()


def enhance(page: str) -> str:
    modes = """
      <div id="studyModes" role="group" aria-label="Study view">
        <button id="comparison" aria-pressed="true">Comparison</button>
        <button id="parts" aria-pressed="false">Parts catalogue</button>
      </div>"""
    inspector = """
      <aside id="spec" aria-live="polite">
        <small id="partCount"></small>
        <h2 id="partName"></h2>
        <p id="partNote"></p>
        <dl id="measures"></dl>
        <small>Compare this part</small>
        <div id="examples"></div>
      </aside>"""
    controls = """
      <div id="orbitControls" role="group" aria-label="Inspect part">
        <button id="leftView">From left</button>
        <button id="rightView">From right</button>
        <button id="less" aria-label="Zoom out">−</button>
        <button id="more" aria-label="Zoom in">+</button>
      </div>"""
    photo = '<img alt="Rectified municipal photograph" />'
    edits = {
        "</style>": source("css") + "\n</style>",
        "</header>": modes + "\n</header>",
        "<h1></h1>": '<h1></h1><select id="part" aria-label="Architectural part"></select>',
        photo: '<div class="detailPhoto">' + photo + "</div>",
        "</main>": inspector + "\n</main>",
        "<section>": "<section>" + controls,
        "function align() {": "function align() {\n        showPart();",
        "camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();": """
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
          if (selectedPart) framePhoto();
        } else if (selectedPart) {
          orbitPart();""",
        "load(0);": source("js") + "\nload(0);",
    }
    if 'id="studyModes"' in page:
        raise ValueError("Catalogue already present")
    for anchor, replacement in edits.items():
        if page.count(anchor) != 1:
            raise ValueError("Missing or repeated gallery anchor " + anchor)
        page = page.replace(anchor, replacement)
    return page.replace("Drag either model to orbit.", "Drag a model to orbit.")
