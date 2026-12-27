import {match} from 'ts-pattern';

// Everything that can go wrong outside of Mochi's control.
export type MochiError =
    | {kind: 'missing-file', file: string}
    | {kind: 'cannot-read', file: string, reason: string}
    | {kind: 'cannot-watch', reason: string}
    | {kind: 'cannot-remember', reason: string}
    | {kind: 'no-battery', reason: string};

export type Result<T, E extends MochiError = MochiError> =
    | {kind: 'ok', value: T}
    | {kind: 'error', error: E};

const reasonOf = (thrown: unknown): string => thrown instanceof Error ? thrown.message : String(thrown);

// Turns something that may throw into a result, so nobody can forget the error.
export function attempt<T, E extends MochiError>(
    action: () => T, describe: (reason: string, thrown: unknown) => E,
): Result<T, E> {
    try {
        return {kind: 'ok', value: action()};
    } catch (thrown) {
        return {kind: 'error', error: describe(reasonOf(thrown), thrown)};
    }
}

export function report(error: MochiError): void {
    match(error)
        // No file means the usual choice.
        .with({kind: 'missing-file'}, () => {})
        .with({kind: 'cannot-read'}, ({file, reason}) => console.warn(`Mochi cannot read ${file}: ${reason}`))
        // The system can run out of file watchers. Changes then wait for the next login.
        .with({kind: 'cannot-watch'}, ({reason}) => console.warn(`Mochi cannot watch for changes: ${reason}`))
        // On a full disk Mochi says hello as if you were new next time.
        .with({kind: 'cannot-remember'}, ({reason}) => console.warn(`Mochi cannot remember you: ${reason}`))
        // Many computers have no battery, and it also happens when Mochi leaves early.
        .with({kind: 'no-battery'}, () => {})
        .exhaustive();
}
