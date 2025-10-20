const express = require('express');
const app = express();
const request = require('request');
const path = require('path');
const querystring = require('node:querystring');

var client_id = '7354254814454ecbbef62bcc4d680591';
var redirect_uri = 'http://localhost:3000/callback';
var client_secret = '5beb5d19d27b49688a13a3bdbf65bdb3';
var scope = 'user-read-private user-read-playback-state playlist-read-private user-library-read user-modify-playback-state playlist-modify-public playlist-modify-private';


// Built-in middleware
app.use(express.json());
app.use(require('cookie-parser')());

// Basic route
app.get('/', (req, res) => {
    const accessToken = req.cookies.access_token;

    // 2. Check if the token exists
    if (!accessToken) {
        // If NO token, render the homepage and tell it to show the login button.
        res.send('You are nog loggin in yet <a href="/login">LOGIN</a>');
    } else {
        // 3. If a token EXISTS, redirect to the main app/dashboard.
        // In a real app, you would verify the token's validity here before redirecting.
        // If verification fails, you would clear the cookie and show the login button.
        res.sendFile((path.join(__dirname, "public/app.html")));
    }
});

// Login by redirecting to spotify auth
app.get('/login', (req, res) => {
    const authUrl = 'https://accounts.spotify.com/authorize?' + querystring.stringify({ response_type: 'code', client_id, scope, redirect_uri });
    res.redirect(authUrl);
});

app.get('/callback', async (req, res) => {
    // Get access token with code provided
    const code = req.query.code;
    const response = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
            'Authorization': 'Basic ' + Buffer.from(client_id + ':' + client_secret).toString('base64'),
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: querystring.stringify({
            code,
            redirect_uri,
            grant_type: 'authorization_code'
        })
    });

    const data = await response.json();
    if (data.error) {
        console.log("Error with token JSON");
        return res.status(400).send('Token exchange failed: ' + data.error_description);
    }

    // console.log("Token aquired and redirect to app with token provided");
    res.cookie('access_token', data.access_token, { httpOnly: true, sameSite: 'lax', maxAge: data.expires_in * 1000 });

    // Redirect to your app UI with user_id param
    res.redirect(`/`);
});

app.get('/api/name', async (req, res) => {
    const accessToken = req.cookies.access_token;
    if (!accessToken) {
        res.redirect("/");
    } else {
        const result = await spotifyRequest('https://api.spotify.com/v1/me', 'GET', accessToken);
        if (result.status === 200) {
            res.send(result.data.display_name);
        }
    }
});

app.get('/api/playlists', async (req, res) => {
    const accessToken = req.cookies.access_token;
    if (!accessToken) {
        res.redirect("/");
    } else {
        // Paginated request
        let playlists = {};
        let url = `https://api.spotify.com/v1/me/playlists?limit=50&offset=0`;

        do {
            let result = await spotifyRequest(url, 'GET', accessToken);
            if (result.status === 200) {
                // console.log(result.data.items);
                result.data.items.forEach(playlist => {
                    // console.log(playlist.name);
                    playlists[playlist.id] = { name: playlist.name, owner: playlist.owner.display_name };
                });

                url = result.data.next;
            } else {
                return { status: 500, error: result.error };
            }
        } while (url != null);

        res.send({ status: 200, data: playlists });
    }
});

app.get('/api/tracks', async (req, res) => {
    const accessToken = req.cookies.access_token;
    const includedPlaylists = req.cookies.playlists.split(',') || [];
    if (!accessToken) {
        res.redirect("/");
    } else {
        let tracks = {};

        for (const playlist_id of includedPlaylists) {
            if (playlist_id == 'liked_songs') {
                let url = `https://api.spotify.com/v1/me/tracks?limit=50&offset=0`;

                do {
                    let result = await spotifyRequest(url, 'GET', accessToken);
                    if (result.status === 200) {
                        // console.log(result.data.items);
                        result.data.items.forEach(track => {
                            // console.log(playlist.name);
                            tracks[track.track.id] = { name: track.track.name, artist: track.track.artists[0].name };
                        });

                        url = result.data.next;
                    } else {
                        return { status: 500, error: result.error };
                    }
                } while (url != null);
            } else {
                let url = `https://api.spotify.com/v1/playlists/${playlist_id}/tracks?limit=50&offset=0`;

                do {
                    let result = await spotifyRequest(url, 'GET', accessToken);
                    if (result.status === 200) {
                        // console.log(result.data.items);
                        result.data.items.forEach(track => {
                            // console.log(playlist.name);
                            tracks[track.track.id] = { name: track.track.name, artist: track.track.artists[0].name };
                        });

                        url = result.data.next;
                    } else {
                        return { status: 500, error: result.error };
                    }
                } while (url != null);
            }
        }



        res.send({ status: 200, data: tracks });
    }
});


// Generic function to fetch from Spotify API with error handling and rate limiting
async function spotifyRequest(endpoint, method, access_token, in_body = null) {
    let result;

    // Retry until anything yields (not a timeout)
    while (true) {
        try {
            // Make request
            result = await fetch(endpoint, {
                method: method,
                headers: { 'Authorization': 'Bearer ' + access_token, 'Content-Type': 'application/json' },
                body: in_body
            });
        } catch (networkError) {
            return { status: 500, error: result };
        }

        if (result.status === 401) {
            return { status: 401, error: result };
        }

        if (result.status === 404) {
            return { status: 404, error: result };
        }

        if (result.status === 429) {
            const retryAfter = result.headers.get("Retry-After");
            const waitTime = ((retryAfter ? parseInt(retryAfter, 10) : 1) * 1000) + 1000;
            console.log(`Rate limited. Retrying after ${waitTime} ms. (URL: ${url})`);

            await new Promise(r => setTimeout(r, waitTime));
            continue;
        }

        try {
            const data = await result.json();
            if (data) {
                return { status: 200, data: data };
            } else {
                return { status: 200 };
            }
        } catch (jsonError) {
            return { status: 500, error: jsonError };
        }
    }
}


// Error handler
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
});

app.get('/logout', async (req, res) => {
    res.clearCookie('access_token');
    res.redirect('/');
});

// app.get('/api/debug', async (req, res) => {
//     console.log(req.cookies);
//     res.send(200);
// });


app.use(express.static(__dirname + '/public'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
});