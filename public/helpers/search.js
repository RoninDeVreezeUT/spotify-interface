const includeSearch = document.getElementById('include-search');
includeSearch.addEventListener("input", search);
const excludeSearch = document.getElementById('exclude-search');
excludeSearch.addEventListener("input", search);
const clearSearch = document.getElementById('clear-search');
clearSearch.addEventListener("click", () => {
    includeSearch.value = "";
    excludeSearch.value = "";
    search();
});

const playSelection = document.getElementById('play-button');
playSelection.addEventListener("click", async () => {
    const elements = document.querySelectorAll('.track[show="true"]');
    let trackList = [];
    Array.from(elements).map((el) => { trackList.push(el.getAttribute("track-id")) });
    // const result = await fetch("api/play");

    // const response = await fetch("api/play", {
    //     method: "POST",
    //     headers: {
    //         "Content-Type": "text/html",
    //     },
    //     body: "HELLO"
    // });

    // const dataToSend = { message: "HELLO" };

    console.log(trackList);
    const response = await fetch("api/play", {
        method: "POST",
        headers: {
            // 1. Tell the server you're sending JSON
            "Content-Type": "application/json",
        },
        // 2. Stringify the object to send it
        body: JSON.stringify(trackList)
    });

});

function search() {
    const include = includeSearch.value.toLowerCase().split(",");
    const exclude = excludeSearch.value.toLowerCase().split(",");
    const tracks = document.getElementsByClassName("track");

    for (const [id, track] of Object.entries(tracks)) {
        if (includeSearch.value.trim() == "") { track.setAttribute("show", true); return; }
        let elegible = false;
        const st = track.getAttribute("search-text").toLowerCase();
        include.forEach(include_item => {
            // console.log(include_item);

            if (include_item.trim() != "") {
                if (st.includes(include_item.trim())) {
                    console.log(st + " contains " + include_item.trim());
                    elegible = true;
                } else {
                    console.log(st + " does not contains " + include_item.trim());
                }
            }
        });

        // console.log(st + " is " + elegible);
        track.setAttribute("show", elegible);
    }
}