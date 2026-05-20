import { test, expect } from "@odoo/hoot";
import { animationFrame, edit, queryAll, queryOne, tick } from "@odoo/hoot-dom";
import { contains, mountWithCleanup } from "@web/../tests/web_test_helpers";
import { setupPosEnv } from "@point_of_sale/../tests/unit/utils";
import { definePosModels } from "@point_of_sale/../tests/unit/data/generate_model_definitions";
import { FloorScreen } from "@pos_restaurant/app/screens/floor_screen/floor_screen";
import { mountPosApp } from "../util";

definePosModels();

async function setupFloorTest() {
    const store = await setupPosEnv();
    store.session.state = "opened";
    store.config.set_tip_after_payment = false;
    store.deviceSync.readDataFromServer = async () => {};
    store.getServerOrders = async () => [];
    return store;
}

async function mountFloorScreen(store) {
    store.router.state.current = "FloorScreen";
    store.router.state.params = {};
    await mountWithCleanup(FloorScreen);
    await animationFrame();
}

function getVisibleTableNumbers() {
    return queryAll(".o_fp_table .o_fp_table_number").map((el) => el.textContent.trim());
}

async function clickPlanButton() {
    await contains(".table-button").click();
    await animationFrame();
}

test.tags("desktop");
test("FloorScreenTour: mounted FloorScreen switches floors, opens a table, and adds a floor", async () => {
    const store = await setupFloorTest();
    await mountFloorScreen(store);

    const activeFloor = queryOne(".floor-selector .button-floor.active");
    expect(activeFloor.textContent.trim()).toBe("Main Floor");
    expect(getVisibleTableNumbers()).toInclude("1");
    expect(getVisibleTableNumbers()).toInclude("2");
    expect(getVisibleTableNumbers()).toInclude("4");

    await contains(".floor-selector .button-floor:contains(Patio)").click();
    expect(queryOne(".floor-selector .button-floor.active").textContent.trim()).toBe("Patio");
    expect(getVisibleTableNumbers()).toInclude("101");
    expect(getVisibleTableNumbers()).toInclude("102");
    expect(getVisibleTableNumbers()).toInclude("103");

    await contains(".edit-plan").click();
    expect(store.floorPlan.editMode).toBe(true);

    await contains(".toolbar-floor-selector").click();
    await contains(".toolbar-floor-selector-item:contains(Add Floor)").click();
    expect(queryOne(".modal-title").textContent.trim()).toBe("New Floor");
    queryOne(".modal-body textarea").focus();
    await edit("Test Floor");
    await animationFrame();
    await contains(".modal-footer button.btn-primary").click();
    await tick();
    await animationFrame();

    expect(store.floorPlan.floors.some((f) => f.name === "Test Floor")).toBe(true);
    expect(store.floorPlan.selectedFloor.name).toBe("Test Floor");
    expect(queryOne(".toolbar-floor-selector").textContent.trim()).toBe("Test Floor");
});

test.tags("desktop");
test("Full flow: mount PosApp, return to the same floor, select table, add product, pay with cash", async () => {
    const store = await setupFloorTest();
    await mountPosApp(store);

    await contains(".floor-selector .button-floor:contains(Patio)").click();
    await contains(".o_fp_table[data-table_id='14']").click();
    expect(store.router.state.current).toBe("ProductScreen");
    expect(store.getOrder().table_id.id).toBe(14);

    await clickPlanButton();
    expect(store.router.state.current).toBe("FloorScreen");
    expect(queryOne(".floor-selector .button-floor.active").textContent.trim()).toBe("Patio");

    await contains(".o_fp_table[data-table_id='14']").click();
    expect(store.router.state.current).toBe("ProductScreen");

    await contains('.product-sortable[data-product-id="5"]').click();
    const order = store.getOrder();
    expect(order.table_id.id).toBe(14);
    expect(order.lines).toHaveLength(1);
    expect(order.lines[0].product_id.product_tmpl_id.id).toBe(5);

    await contains(".pay-order-button").click();
    await contains(".paymentmethod:contains(Cash)").click();
    expect(order.payment_ids).toHaveLength(1);

    await contains(".validation-button.highlight").click();
    await tick();
    await animationFrame();

    expect(order.state).toBe("paid");
    expect(store.router.state.current).toBe("FeedbackScreen");

    await contains(".feedback-screen .validation").click();
    await animationFrame();
    expect(store.router.state.current).toBe("FloorScreen");
});

test.tags("desktop");
test("no_ghost_floor: deleted floor does not reappear after operations", async () => {
    const store = await setupFloorTest();
    await mountFloorScreen(store);
    await contains(".edit-plan").click();

    const floorPlan = store.floorPlan;
    expect(floorPlan.editMode).toBe(true);
    const ghostFloor = floorPlan.addFloor("Ghost Floor");
    floorPlan.addTable("square");
    expect(floorPlan.floors.some((f) => f.name === "Ghost Floor")).toBe(true);
    expect(floorPlan.selectedFloor.name).toBe("Ghost Floor");

    await floorPlan.removeFloor(ghostFloor.uuid);
    expect(floorPlan.floors.some((f) => f.name === "Ghost Floor")).toBe(false);

    floorPlan.setEditMode(false);
    await animationFrame();
    expect(floorPlan.floors.some((f) => f.name === "Ghost Floor")).toBe(false);
});

test.tags("desktop");
test("test_add_new_table_number_with_multi_floor: table numbers increment per floor", async () => {
    const store = await setupFloorTest();
    await mountFloorScreen(store);
    await contains(".edit-plan").click();

    const floorPlan = store.floorPlan;
    expect(floorPlan.editMode).toBe(true);

    const mainFloor = floorPlan.floors.find((f) => f.name === "Main Floor");
    floorPlan.selectFloorByUuid(mainFloor.uuid);
    const newMainTable = floorPlan.addTable("square");
    expect(newMainTable.tableNumber).toBe(mainFloor.getMaxTableNumber());
    expect(floorPlan.selectedFloor.name).toBe("Main Floor");

    const patioFloor = floorPlan.floors.find((f) => f.name === "Patio");
    floorPlan.selectFloorByUuid(patioFloor.uuid);
    const newPatioTable = floorPlan.addTable("square");
    expect(newPatioTable.tableNumber).toBe(patioFloor.getMaxTableNumber());
    expect(floorPlan.selectedFloor.name).toBe("Patio");
});
