import Fig from "./figures";

// Drafts are isolated from the tray until the client chooses Done.
export function editFigure(figure, preview, commit) {
  const panel = document.querySelector("#appearance");
  const catalog = Fig[figure.t];
  const original = catalog.look(figure.v);
  let draft = { ...original };
  const display = panel.querySelector(".preview");
  const options = panel.querySelector(".options");
  const paint = () => display.replaceChildren(preview(draft));
  const choose = (key, value) => {
    draft = { ...draft, [key]: value };
    paint();
  };
  options.replaceChildren();
  function swatches(
    title,
    key,
    colors,
    names,
    order = colors.map((_, i) => i),
  ) {
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = title;
    group.append(legend);
    for (const i of order) {
      const button = document.createElement("button");
      button.type = "button";
      button.style.setProperty("--sample", colors[i]);
      button.title = names[i];
      button.setAttribute("aria-label", names[i]);
      button.setAttribute("aria-pressed", draft[key] === i);
      button.onclick = () => {
        group
          .querySelector("[aria-pressed=true]")
          .setAttribute("aria-pressed", false);
        button.setAttribute("aria-pressed", true);
        choose(key, i);
      };
      group.append(button);
    }
    options.append(group);
  }
  function select(title, key, choices) {
    const label = document.createElement("label");
    label.textContent = title;
    const list = document.createElement("select");
    for (const [value, name] of Object.entries(choices))
      list.add(new Option(name, value));
    list.value = String(draft[key]);
    list.onchange = () =>
      choose(key, key === "dress" ? list.value === "true" : list.value);
    label.append(list);
    options.append(label);
  }
  swatches(
    "Skin tone",
    "skin",
    Fig.skinTones,
    [
      "Deep brown",
      "Light tan",
      "Dark brown",
      "Warm tan",
      "Golden brown",
      "Light beige",
      "Very dark brown",
      "Medium brown",
    ],
    [5, 1, 3, 4, 7, 0, 2, 6],
  );
  if (catalog.canStyle)
    select("Hair or head covering", "style", {
      short: "Short",
      long: "Long",
      curls: "Curls",
      bun: "Bun",
      tails: "Two ponytails",
      none: "No hair",
      wrap: "Headscarf",
    });
  if (!["wizard", "fire", "officer"].includes(figure.t))
    swatches("Hair color", "hair", Fig.hairColors, [
      "Dark brown",
      "Chestnut",
      "Black",
      "Brown",
      "Deep brown",
      "Blond",
      "Gray",
      "Purple",
    ]);
  if (catalog.canDress)
    select("Clothes", "dress", { false: "Pants", true: "Dress" });
  if (catalog.canColor)
    swatches(
      "Clothing color",
      "outfit",
      figure.t === "wizard" ? catalog.a : Fig.clothes,
      figure.t === "wizard"
        ? ["Indigo", "Plum", "Green", "Red", "Gray", "Ochre"]
        : ["Red", "Teal", "Gold", "Green", "Purple", "Pink"],
    );
  panel.querySelector("#applyLook").onclick = () => {
    if (Object.keys(draft).some((key) => draft[key] !== original[key]))
      commit(Object.freeze(draft));
    panel.close();
  };
  panel.onclose = () => {
    display.replaceChildren();
    options.replaceChildren();
    panel.querySelector("#applyLook").onclick = null;
  };
  paint();
  panel.showModal();
}
