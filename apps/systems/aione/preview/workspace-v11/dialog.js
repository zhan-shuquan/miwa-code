export function modal(title) {
  const d = document.createElement("dialog");
  d.className = "pw pw-dialog";
  d.innerHTML = `<header><h2></h2><button data-close aria-label="关闭">×</button></header><div data-dialog-body></div>`;
  d.querySelector("h2").textContent = title;
  document.body.append(d);
  d.querySelector("[data-close]").onclick = () => d.close();
  d.addEventListener("click", (e) => {
    if (e.target === d) {
      const b = d.getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        d.close();
    }
  });
  d.addEventListener("close", () => d.remove());
  d.showModal();
  return d;
}
