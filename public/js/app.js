
document.addEventListener("DOMContentLoaded", () => {
  console.log("Galaxy Control Center initialized.");

  const enterButton = document.querySelector(".enter-btn");

  if (enterButton) {
    enterButton.addEventListener("click", (event) => {
      console.log("Opening Galaxy Administration Portal...");
    });
  }
});
