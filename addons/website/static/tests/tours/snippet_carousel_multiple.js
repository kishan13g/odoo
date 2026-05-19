import {
    changeOptionInPopover,
    clickOnSave,
    insertSnippet,
    registerWebsitePreviewTour,
} from "@website/js/tours/tour_utils";

function goToSlide(slideIdx) {
    return [
        {
            content: `Click on slide #${slideIdx}`,
            trigger: `:iframe .carousel-indicators > button:nth-child(${slideIdx})`,
            run: "click",
        },
        {
            content: "Check that that slide is active",
            trigger: `:iframe .s_carousel_multiple_item:nth-child(${slideIdx}).active`,
        },
        {
            content: "Check that we slid to that slide",
            trigger: `:iframe .carousel-indicators > button:nth-child(${slideIdx}).active`,
        },
    ];
}

registerWebsitePreviewTour(
    "snippet_carousel_multiple",
    {
        edition: true,
    },
    () => [
        ...insertSnippet({
            id: "s_carousel_multiple",
            name: "Carousel Multiple",
            groupName: "Intro",
        }),
        {
            content: "Click on the carousel",
            trigger: ":iframe .s_carousel_multiple",
            run: "click",
        },
        ...changeOptionInPopover(
            "Carousel Multiple",
            "Displayed slides",
            ".o-dropdown-item[data-action-value='1']"
        ),
        {
            content: "Check that we are on the first slide",
            trigger: ":iframe .carousel-indicators > button:nth-child(1).active",
        },
        ...goToSlide(4),
        // Change displayed slides back to 4
        ...changeOptionInPopover(
            "Carousel Multiple",
            "Displayed slides",
            ".o-dropdown-item[data-action-value='4']"
        ),
        ...clickOnSave(),
        ...goToSlide(3),
        {
            content: "Slide to the next slide",
            trigger: ":iframe .carousel-control-next",
            run: "click",
        },
        // Since we display 4 slides, clicking "next" from slide 3 should loop
        // to the first slide
        {
            content: "Check that we slid to the 1st slide",
            trigger: ":iframe .carousel-indicators > button:nth-child(1).active",
        },
    ]
);
