// Entry point: wires core logic, services and UI together.
// UI arrives in step 3; for now this just proves the build works.
const app = document.querySelector<HTMLDivElement>('#app');
if (app) app.textContent = 'Zillion';
