declare module 'pace-js' {
  const Pace: { start: (options?: { restartOnRequestAfter?: number | boolean }) => void };
  export default Pace;
}
