
interface AccessJWTHeader {
    alg: string;
    kid: string;
}

interface AccessJWTPayload {
    iss?: string;
    aud?: string | string[];
    exp?: number;
    nbf?: number;
    email?: string;
}

interface AccessJWK {
    kid: string;
    kty: string;
    n: string;
    e: string;
    alg?: string;
    use?: string;
}

interface AccessJWKS {
    keys: AccessJWK[];
}

const TEAM_DOMAIN =
    "https://divine-paper-b748.cloudflareaccess.com";

const APPLICATION_AUD =
    "47bfbf96ca4a9a86040a13e5158b3f856ea1b8dd3f56ade681940bd596e7e988";

function decodeBase64URL(value: string): Uint8Array {
    const base64 = value
        .replace(/-/g, "+")
        .replace(/_/g, "/");

    const padded = base64.padEnd(
        Math.ceil(base64.length / 4) * 4,
        "=",
    );

    const binary = atob(padded);

    return Uint8Array.from(
        binary,
        (character) => character.charCodeAt(0),
    );
}

function decodeJSON<T>(value: string): T {
    const bytes = decodeBase64URL(value);

    return JSON.parse(
        new TextDecoder().decode(bytes),
    ) as T;
}

async function verifyAccessToken(
    token: string,
): Promise<boolean> {
    try {
        if (token.length > 16384) {
            return false;
        }

        const parts = token.split(".");

        if (parts.length !== 3) {
            return false;
        }

        const [encodedHeader, encodedPayload, encodedSignature] =
            parts;

        const header = decodeJSON<AccessJWTHeader>(
            encodedHeader,
        );

        const payload = decodeJSON<AccessJWTPayload>(
            encodedPayload,
        );

        if (
            header.alg !== "RS256" ||
            !header.kid ||
            payload.iss !== TEAM_DOMAIN ||
            typeof payload.exp !== "number" ||
            payload.exp <= Math.floor(Date.now() / 1000) ||
            (
                payload.nbf !== undefined &&
                payload.nbf > Math.floor(Date.now() / 1000)
            )
        ) {
            return false;
        }

        const audiences = Array.isArray(payload.aud)
            ? payload.aud
            : [payload.aud];

        if (!audiences.includes(APPLICATION_AUD)) {
            return false;
        }

        const response = await fetch(
            `${TEAM_DOMAIN}/cdn-cgi/access/certs`,
            {
                headers: {
                    Accept: "application/json",
                },
            },
        );

        if (!response.ok) {
            return false;
        }

        const jwks = await response.json() as AccessJWKS;

        const signingKey = jwks.keys.find(
            (key) =>
                key.kid === header.kid &&
                key.kty === "RSA" &&
                (!key.alg || key.alg === "RS256") &&
                (!key.use || key.use === "sig"),
        );

        if (!signingKey) {
            return false;
        }

        const publicKey = await crypto.subtle.importKey(
            "jwk",
            signingKey as JsonWebKey,
            {
                name: "RSASSA-PKCS1-v1_5",
                hash: "SHA-256",
            },
            false,
            ["verify"],
        );

        const signature = decodeBase64URL(
            encodedSignature,
        );

        const signedContent = new TextEncoder().encode(
            `${encodedHeader}.${encodedPayload}`,
        );

        return await crypto.subtle.verify(
            "RSASSA-PKCS1-v1_5",
            publicKey,
            signature,
            signedContent,
        );

    } catch (error) {
        console.error("Access JWT verification failed:", error);
        return false;
    }
}

export const onRequest: PagesFunction = async ({
    request,
    next,
}) => {
    const token = request.headers.get(
        "Cf-Access-Jwt-Assertion",
    );

    if (!token) {
        return Response.json(
            {
                success: false,
                error: "Authentication required.",
            },
            {
                status: 401,
                headers: {
                    "Cache-Control": "no-store",
                },
            },
        );
    }

    const verified = await verifyAccessToken(token);

    if (!verified) {
        return Response.json(
            {
                success: false,
                error: "Access denied.",
            },
            {
                status: 403,
                headers: {
                    "Cache-Control": "no-store",
                },
            },
        );
    }

    const response = await next();

    response.headers.set(
        "Cache-Control",
        "no-store",
    );

    return response;
};

