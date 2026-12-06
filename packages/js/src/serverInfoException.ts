export class ServerInfoException extends Error {
    constructor(
        message: string,
        readonly errorCode: string,
    ) {
        super(message);
        this.name = 'ServerInfoException';
        Object.setPrototypeOf(this, new.target.prototype);
    }
}
