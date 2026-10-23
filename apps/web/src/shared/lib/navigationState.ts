/** True once the user navigated inside the SPA (set by app/RouteEffects). Used to move focus to <main> on route changes, never on first load. */
let navigated = false;
export const markNavigated = (): void => {
  navigated = true;
};
export const hasNavigated = (): boolean => navigated;
