/** A refusal of the service as plain text. Only a safe message is given to it (UIUX.md section 5). */
export function ServerError({ message }: { message: string }) {
  return (
    <p role="alert" className="form-error">
      {message}
    </p>
  );
}
