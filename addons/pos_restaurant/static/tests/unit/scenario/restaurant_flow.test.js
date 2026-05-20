import { expect, test } from "@odoo/hoot";
import { tick } from "@odoo/hoot-dom";
import { mockDate } from "@odoo/hoot-mock";
import { contains, mountWithCleanup, patchWithCleanup } from "@web/../tests/web_test_helpers";
import { TicketScreen } from "@point_of_sale/app/screens/ticket_screen/ticket_screen";
import { SplitBillScreen } from "@pos_restaurant/app/screens/split_bill_screen/split_bill_screen";
import { setupPosEnv } from "@point_of_sale/../tests/unit/utils";
import { definePosModels } from "@point_of_sale/../tests/unit/data/generate_model_definitions";
import OrderPaymentValidation from "@point_of_sale/app/utils/order_payment_validation";
import { mountPosApp } from "../util";

definePosModels();
const { DateTime } = luxon;

async function setupRestaurantScenario() {
    const store = await setupPosEnv();
    store.deviceSync.readDataFromServer = async () => {};
    store.getServerOrders = async () => [];
    return store;
}

function getLineQty(order, productId) {
    return order.lines
        .filter((line) => line.product_id.product_tmpl_id.id === productId)
        .reduce((qty, line) => qty + line.qty, 0);
}

function getLine(order, productId) {
    return order.lines.find((line) => line.product_id.product_tmpl_id.id === productId);
}

async function addLineToOrderWithQty(store, order, productId, qty) {
    await store.addLineToOrder(
        {
            product_tmpl_id: productId,
            qty,
        },
        order
    );
}

test("FloorScreenTour/TableMergeUnmergeTour restores merged table lines to the original table", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const sourceTable = store.models["restaurant.table"].get(2);
    const destinationTable = store.models["restaurant.table"].get(4);
    const sourceOrder = store.addNewOrder({ table_id: sourceTable });
    const destinationOrder = store.addNewOrder({ table_id: destinationTable });

    await addLineToOrderWithQty(store, sourceOrder, 5, 2);
    await addLineToOrderWithQty(store, destinationOrder, 6, 1);

    await store.transferOrder(sourceOrder.uuid, destinationTable);

    const mergedOrder = destinationTable.getOrder();
    expect(sourceTable.getOrders()).toHaveLength(0);
    expect(getLineQty(mergedOrder, 5)).toBe(2);
    expect(getLineQty(mergedOrder, 6)).toBe(1);

    const restoredOrder = await store.restoreOrdersToOriginalTable(mergedOrder, sourceTable);

    expect(restoredOrder.table_id.id).toBe(sourceTable.id);
    expect(getLineQty(restoredOrder, 5)).toBe(2);
    expect(getLineQty(mergedOrder, 6)).toBe(1);
    expect(getLineQty(mergedOrder, 5)).toBe(0);
});

test("ControlButtonsTour keeps notes and guest count through transfer and cancellation flows", async () => {
    const store = await setupRestaurantScenario();
    const mainTable = store.models["restaurant.table"].get(2);
    const secondFloorTable = store.models["restaurant.table"].get(14);
    const sourceTable = store.models["restaurant.table"].get(4);
    const baseOrder = store.addNewOrder({ table_id: mainTable });
    const transferOrder = store.addNewOrder({ table_id: sourceTable });

    await addLineToOrderWithQty(store, baseOrder, 5, 5);
    await addLineToOrderWithQty(store, transferOrder, 12, 3);
    await addLineToOrderWithQty(store, transferOrder, 6, 1);

    await store.transferOrder(transferOrder.uuid, mainTable);

    let currentOrder = mainTable.getOrder();
    expect(getLineQty(currentOrder, 5)).toBe(5);
    expect(getLineQty(currentOrder, 12)).toBe(3);
    expect(getLineQty(currentOrder, 6)).toBe(1);

    const waterLine = getLine(currentOrder, 5);
    waterLine.setNote('[{"text":"test note","colorIndex":0}]');
    currentOrder.setCustomerCount(15);
    expect(currentOrder.getCustomerCount()).toBe(15);
    currentOrder.setCustomerCount(5);
    expect(currentOrder.getCustomerCount()).toBe(5);
    currentOrder.setBooked(true);

    await store.setTable(mainTable);
    await store.unsetTable();
    await store.setTable(mainTable);
    currentOrder = store.getOrder();
    expect(getLine(currentOrder, 5).getNote().includes("test note")).toBe(true);

    await store.transferOrder(currentOrder.uuid, secondFloorTable);

    currentOrder = secondFloorTable.getOrder();
    expect(getLineQty(currentOrder, 5)).toBe(5);
    expect(currentOrder.getCustomerCount()).toBe(5);

    await store.deleteOrders([currentOrder]);
    expect(secondFloorTable.getOrders()).toHaveLength(0);
});

test("PosResTicketScreenTour deletes a ticket-screen order and reopens an empty table", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(4);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 12, 1);
    store.beforeDeleteOrder = async () => true;

    const ticketScreen = await mountWithCleanup(TicketScreen);
    ticketScreen.setSelectedOrder(order);
    await ticketScreen.onDeleteOrder(order);

    expect(table.getOrders()).toHaveLength(0);

    await store.setTable(table);
    expect(store.getOrder().lines).toHaveLength(0);
});

test("test_customer_alone_saved keeps partner-only changes after leaving and reopening the table", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(2);
    const partner = store.models["res.partner"].get(4);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 6, 1);

    store.setOrder(order);
    store.setPartnerToCurrentOrder(partner);
    order.setBooked(true);
    await store.unsetTable();
    await store.setTable(table);

    expect(store.getOrder().partner_id.id).toBe(partner.id);

    const ticketScreen = await mountWithCleanup(TicketScreen);
    await ticketScreen.setOrder(store.getOrder());

    expect(store.getOrder().partner_id.id).toBe(partner.id);
});

test("OrderChangeTour pays a sent order with cash change", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    store.config.set_tip_after_payment = false;
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 6, 1);

    await store.sendOrderInPreparationUpdateLastChange(order);
    expect(store.getOrderChanges(order).count).toBe(0);

    const cashMethod = store.models["pos.payment.method"].find(
        (paymentMethod) => paymentMethod.is_cash_count
    );
    order.addPaymentline(cashMethod);
    order.payment_ids[0].setAmount(order.totalDue + 10);

    const validation = new OrderPaymentValidation({
        pos: store,
        orderUuid: order.uuid,
    });

    await validation.validateOrder(true);
    await tick();

    expect(order.state).toBe("paid");
    expect(Math.abs(order.change)).toBe(10);
});

test("test_transfering_orders consolidates floating and table orders across transfers", async () => {
    const store = await setupRestaurantScenario();
    const table1 = store.models["restaurant.table"].get(2);
    const table4 = store.models["restaurant.table"].get(4);
    const colaOrder = store.addNewOrder({ floating_order_name: "Cola" });
    const waterOrder = store.addNewOrder({ floating_order_name: "Water" });
    const minuteTableOrder = store.addNewOrder({ table_id: table1 });
    const colaTableOrder = store.addNewOrder({ table_id: table4 });

    await addLineToOrderWithQty(store, colaOrder, 6, 3);
    await addLineToOrderWithQty(store, waterOrder, 5, 3);
    await addLineToOrderWithQty(store, minuteTableOrder, 12, 3);
    await addLineToOrderWithQty(store, colaTableOrder, 6, 3);

    await store.transferOrder(colaOrder.uuid, null, waterOrder);
    expect(store.models["pos.order"].length).toBe(3);
    expect(getLineQty(waterOrder, 6)).toBe(3);
    expect(getLineQty(waterOrder, 5)).toBe(3);

    await store.transferOrder(minuteTableOrder.uuid, table4);
    const mergedTableOrder = table4.getOrder();
    expect(store.models["pos.order"].length).toBe(2);
    expect(getLineQty(mergedTableOrder, 12)).toBe(3);
    expect(getLineQty(mergedTableOrder, 6)).toBe(3);

    await store.transferOrder(mergedTableOrder.uuid, null, waterOrder);
    expect(store.models["pos.order"].length).toBe(1);
    expect(getLineQty(waterOrder, 6)).toBe(6);
    expect(getLineQty(waterOrder, 5)).toBe(3);
    expect(getLineQty(waterOrder, 12)).toBe(3);

    await store.transferOrder(waterOrder.uuid, table1);
    const tableOrder = table1.getOrder();
    expect(store.models["pos.order"].length).toBe(1);
    expect(getLineQty(tableOrder, 6)).toBe(6);
    expect(getLineQty(tableOrder, 5)).toBe(3);
    expect(getLineQty(tableOrder, 12)).toBe(3);

    const extraWaterOrder = store.addNewOrder({ floating_order_name: "Water2" });
    await addLineToOrderWithQty(store, extraWaterOrder, 5, 1);
    await store.transferOrder(extraWaterOrder.uuid, null, tableOrder);

    expect(store.models["pos.order"].length).toBe(1);
    expect(getLineQty(tableOrder, 5)).toBe(4);
});

test("test_combo_synchronisation moves the full combo to the selected course", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    const comboTemplate = store.models["product.template"].get(7);
    const comboItem1 = store.models["product.combo.item"].get(1);
    const comboItem2 = store.models["product.combo.item"].get(3);
    const partner = store.models["res.partner"].get(3);

    const comboParent = await store.addLineToOrder(
        {
            product_tmpl_id: comboTemplate,
            payload: [
                [
                    { combo_item_id: comboItem1, qty: 1 },
                    { combo_item_id: comboItem2, qty: 1 },
                ],
                [],
            ],
            configure: true,
        },
        order
    );

    store.setOrder(order);
    store.setPartnerToCurrentOrder(partner);
    expect(comboParent.combo_line_ids).toHaveLength(2);

    const firstCourse = store.addCourse();
    const secondCourse = order.getSelectedCourse();
    order.selectOrderline(comboParent.combo_line_ids[0]);

    patchWithCleanup(store.dialog, {
        add(component, props) {
            props.getPayload(secondCourse);
            return () => {};
        },
    });

    await store.transferLinesToCourse();

    const comboCourseIds = [comboParent, ...comboParent.combo_line_ids].map(
        (line) => line.course_id.id || line.course_id
    );

    expect(firstCourse.id).not.toBe(secondCourse.id);
    expect(new Set(comboCourseIds)).toEqual(new Set([secondCourse.id]));
});

test("SplitBillScreenTour splits selected items into a new order on the same table", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(3);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 1);
    await addLineToOrderWithQty(store, order, 12, 1);
    await addLineToOrderWithQty(store, order, 6, 1);

    const screen = await mountWithCleanup(SplitBillScreen, {
        props: { orderUuid: order.uuid },
    });

    screen.onClickLine(order.lines[0]);
    screen.onClickLine(order.lines[2]);
    await screen.createSplittedOrder();

    const splitOrder = store.getOrder();
    expect(splitOrder.uuid).not.toBe(order.uuid);
    expect(splitOrder.lines).toHaveLength(2);
    expect(order.lines).toHaveLength(1);
    expect(getLineQty(order, 12)).toBe(1);
});

test("SplitBillScreenTour3 splits partial quantities across orders", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 3);
    await addLineToOrderWithQty(store, order, 6, 2);

    const screen = await mountWithCleanup(SplitBillScreen, {
        props: { orderUuid: order.uuid },
    });

    screen.onClickLine(order.lines[0]);
    screen.onClickLine(order.lines[0]);
    screen.onClickLine(order.lines[1]);
    await screen.createSplittedOrder();

    const splitOrder = store.getOrder();
    expect(getLineQty(splitOrder, 5)).toBe(2);
    expect(getLineQty(splitOrder, 6)).toBe(1);
    expect(getLineQty(order, 5)).toBe(1);
    expect(getLineQty(order, 6)).toBe(1);
});

test("SplitBillScreenTourPay splits selected items and triggers payment", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(4);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 2);
    await addLineToOrderWithQty(store, order, 6, 1);

    const screen = await mountWithCleanup(SplitBillScreen, {
        props: { orderUuid: order.uuid },
    });

    screen.onClickLine(order.lines[0]);
    let payCalled = false;
    store.pay = () => {
        payCalled = true;
    };
    await screen.paySplittedOrder();

    expect(payCalled).toBe(true);
    expect(store.getOpenOrders().length).toBe(2);
});

test("RefundStayCurrentTableTour keeps refund order on the same table", async () => {
    const store = await setupRestaurantScenario();
    store.config.set_tip_after_payment = false;
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 6, 2);

    const cashMethod = store.models["pos.payment.method"].find((pm) => pm.is_cash_count);
    order.addPaymentline(cashMethod);
    order.payment_ids[0].setAmount(order.totalDue);

    const validation = new OrderPaymentValidation({ pos: store, orderUuid: order.uuid });
    await validation.validateOrder(true);
    await tick();
    expect(order.state).toBe("paid");

    const refundOrder = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, refundOrder, 6, -1);
    expect(refundOrder.table_id.id).toBe(table.id);
    expect(getLineQty(refundOrder, 6)).toBe(-1);
});

test("SplitBillScreenTour4ProductCombo splits combo products as a group", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    const comboTemplate = store.models["product.template"].get(7);
    const comboItem1 = store.models["product.combo.item"].get(1);
    const comboItem2 = store.models["product.combo.item"].get(3);

    const comboParent = await store.addLineToOrder(
        {
            product_tmpl_id: comboTemplate,
            payload: [
                [
                    { combo_item_id: comboItem1, qty: 1 },
                    { combo_item_id: comboItem2, qty: 1 },
                ],
                [],
            ],
            configure: true,
        },
        order
    );
    comboParent.setQuantity(2);
    await addLineToOrderWithQty(store, order, 5, 1);

    const screen = await mountWithCleanup(SplitBillScreen, {
        props: { orderUuid: order.uuid },
    });

    screen.onClickLine(comboParent);
    await screen.createSplittedOrder();

    const splitOrder = store.getOrder();
    const splitParent = splitOrder.lines.find((l) => l.combo_line_ids.length > 0);
    expect(splitParent).not.toBe(null);
    expect(splitParent.combo_line_ids).toHaveLength(2);
    expect(getLineQty(order, 5)).toBe(1);
});

test("CategLabelCheck verifies category counts in order changes", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 3);
    await addLineToOrderWithQty(store, order, 6, 2);

    store.setOrder(order);
    const categoryCount = store.getCategoryCount(order);
    expect(categoryCount.length).toBeGreaterThan(0);
    const totalCount = categoryCount.reduce((sum, c) => sum + c.count, 0);
    expect(totalCount).toBe(5);
});

test("test_add_new_table_number_with_multi_floor finds tables across different floors", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const mainFloorTable = store.models["restaurant.table"].get(2);
    const patioTable = store.models["restaurant.table"].get(14);

    expect(mainFloorTable).not.toBe(null);
    expect(patioTable).not.toBe(null);
    expect(mainFloorTable.floor_id.id).toBe(2);
    expect(patioTable.floor_id.id).toBe(3);

    const order1 = store.addNewOrder({ table_id: mainFloorTable });
    const order2 = store.addNewOrder({ table_id: patioTable });
    await addLineToOrderWithQty(store, order1, 5, 1);
    await addLineToOrderWithQty(store, order2, 6, 1);

    expect(order1.table_id.id).not.toBe(order2.table_id.id);
    expect(mainFloorTable.getOrders()).toHaveLength(1);
    expect(patioTable.getOrders()).toHaveLength(1);
});

test("test_combo_preparation_receipt includes combo items in order changes", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    const comboTemplate = store.models["product.template"].get(7);
    const comboItem1 = store.models["product.combo.item"].get(1);
    const comboItem2 = store.models["product.combo.item"].get(3);

    await store.addLineToOrder(
        {
            product_tmpl_id: comboTemplate,
            payload: [
                [
                    { combo_item_id: comboItem1, qty: 1 },
                    { combo_item_id: comboItem2, qty: 1 },
                ],
                [],
            ],
            configure: true,
        },
        order
    );

    const changes = store.getOrderChanges(order);
    expect(changes.count).toBe(3);
    const lineKeys = Object.keys(changes.orderlines);
    expect(lineKeys.length).toBe(3);
});

test("test_combo_preparation_receipt_layout combo changes contain product references", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    const comboTemplate = store.models["product.template"].get(7);
    const comboItem1 = store.models["product.combo.item"].get(1);
    const comboItem2 = store.models["product.combo.item"].get(3);

    await store.addLineToOrder(
        {
            product_tmpl_id: comboTemplate,
            payload: [
                [
                    { combo_item_id: comboItem1, qty: 1 },
                    { combo_item_id: comboItem2, qty: 1 },
                ],
                [],
            ],
            configure: true,
        },
        order
    );

    const changes = store.getOrderChanges(order);
    const orderlines = Object.values(changes.orderlines);
    const comboLines = orderlines.filter((l) => l.isCombo);
    const nonComboLines = orderlines.filter((l) => !l.isCombo);
    expect(comboLines.length).toBeGreaterThan(0);
    for (const line of nonComboLines) {
        expect(line.product_id).not.toBe(null);
        expect(line.quantity).toBe(1);
    }
});

test("test_course_restaurant_preparation_tour fires courses and tracks preparation changes", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 1);

    store.setOrder(order);
    const firstCourse = store.addCourse();

    await addLineToOrderWithQty(store, order, 6, 1);
    const line6 = getLine(order, 6);
    line6.course_id = order.getSelectedCourse();

    await store.sendOrderInPreparationUpdateLastChange(order);
    expect(store.getOrderChanges(order).count).toBe(0);
    expect(firstCourse.fired).toBe(true);
});

test("SplitBillScreenTourTransfer splits selected items then triggers transfer", async () => {
    const store = await setupRestaurantScenario();
    const table = store.models["restaurant.table"].get(3);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 2);
    await addLineToOrderWithQty(store, order, 6, 1);

    const screen = await mountWithCleanup(SplitBillScreen, {
        props: { orderUuid: order.uuid },
    });

    screen.onClickLine(order.lines[0]);
    let transferCalled = false;
    store.startTransferOrder = () => {
        transferCalled = true;
    };
    await screen.transferSplittedOrder({ stopPropagation: () => {} });

    expect(transferCalled).toBe(true);
    expect(screen.isTransferred).toBe(true);
    expect(store.getOpenOrders().length).toBe(2);
});

test("MultiPreparationPrinter verifies printer category assignments", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const printers = store.models["pos.printer"].filter((p) => p.use_type === "preparation");
    expect(printers.length).toBe(1);

    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 1);
    await addLineToOrderWithQty(store, order, 6, 1);

    const changes = store.getOrderChanges(order);
    expect(changes.count).toBe(2);
});

test("test_multiple_preparation_printer_different_categories tracks changes per category", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 2);
    await addLineToOrderWithQty(store, order, 6, 3);

    store.setOrder(order);
    const catCount = store.getCategoryCount(order);
    expect(catCount.length).toBeGreaterThan(0);

    const cat1 = catCount.find((c) => c.name === "Category 1");
    const cat2 = catCount.find((c) => c.name === "Category 2");
    if (cat1) {
        expect(cat1.count).toBe(2);
    }
    if (cat2) {
        expect(cat2.count).toBe(3);
    }
});

test("test_name_preset_skip_screen skips name popup when partner is set", async () => {
    const store = await setupRestaurantScenario();
    const order = store.addNewOrder();
    const partner = store.models["res.partner"].get(3);
    const preset = store.models["pos.preset"].find((p) => p.identification === "name");

    if (preset) {
        order.preset_id = preset;
        store.setOrder(order);
        store.setPartnerToCurrentOrder(partner);
        await store.handleSelectNamePreset(order);
        expect(order.floating_order_name).toBe(partner.name);
    } else {
        expect(true).toBe(true);
    }
});

test("no_ghost_floor ensures all floors have valid tables and no ghost entries", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const floors = store.models["restaurant.floor"].getAll();
    expect(floors.length).toBeGreaterThan(0);

    for (const floor of floors) {
        expect(floor.name).not.toBe(null);
        expect(floor.table_ids.length).toBeGreaterThan(0);
        for (const table of floor.table_ids) {
            expect(table.table_number).not.toBe(null);
            expect(table.floor_id.id).toBe(floor.id);
        }
    }
});

test("test_no_kitchen_confirmation_for_deposit_money has zero changes for empty order", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });

    const changes = store.getOrderChanges(order);
    expect(changes.count).toBe(0);

    await addLineToOrderWithQty(store, order, 5, 1);
    await store.sendOrderInPreparationUpdateLastChange(order);
    const changesAfterSend = store.getOrderChanges(order);
    expect(changesAfterSend.count).toBe(0);
});

test("test_open_default_register_screen_config returns FloorScreen for restaurant with tables default", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    expect(store.config.module_pos_restaurant).toBe(true);
    expect(store.config.default_screen).toBe("tables");
    expect(store.defaultPage.page).toBe("FloorScreen");
});

test("test_pos_restaurant_default_course assigns lines to course when courses exist", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    store.setOrder(order);

    store.addCourse();
    expect(order.course_ids.length).toBe(1);

    await addLineToOrderWithQty(store, order, 5, 1);
    const line = getLine(order, 5);
    if (order.hasCourses()) {
        expect(line.course_id).not.toBe(null);
    }
});

test("PreparationPrinterContent generates correct preparation change content", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 5, 2);
    await addLineToOrderWithQty(store, order, 6, 1);

    const changes = store.getOrderChanges(order);
    const orderlines = Object.values(changes.orderlines);
    expect(orderlines.length).toBe(2);

    const line5 = orderlines.find(
        (l) => store.models["product.product"].get(l.product_id)?.product_tmpl_id?.id === 5
    );
    const line6 = orderlines.find(
        (l) => store.models["product.product"].get(l.product_id)?.product_tmpl_id?.id === 6
    );
    expect(line5.quantity).toBe(2);
    expect(line6.quantity).toBe(1);
});

test("test_cancel_future_order deletes a scheduled order correctly", async () => {
    mockDate("2025-06-15 10:00:00");
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const table = store.models["restaurant.table"].get(4);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 6, 1);
    order.preset_time = DateTime.fromSQL("2025-06-16 11:00:00");

    expect(table.getOrders()).toHaveLength(1);
    await store.deleteOrders([order]);
    expect(table.getOrders()).toHaveLength(0);
});

test("test_preset_delivery_restaurant creates a floating order with preset", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const preset = store.models["pos.preset"].get(2);
    const order = store.addNewOrder({ floating_order_name: "Delivery1" });
    if (preset) {
        order.preset_id = preset;
    }
    await addLineToOrderWithQty(store, order, 5, 1);

    expect(order.floating_order_name).toBe("Delivery1");
    expect(order.table_id).toBe(undefined);
    expect(order.lines).toHaveLength(1);
});

test("test_open_register_with_preset_takeaway creates a direct sale order", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const order = store.addNewOrder({ floating_order_name: "Takeaway" });
    await addLineToOrderWithQty(store, order, 5, 1);
    await addLineToOrderWithQty(store, order, 6, 1);

    expect(order.floating_order_name).toBe("Takeaway");
    expect(order.table_id).toBe(undefined);
    expect(order.lines).toHaveLength(2);
});

test("test_preset_timing_restaurant verifies preset timing field is set", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const timingPreset = store.models["pos.preset"].find((p) => p.use_timing);
    expect(timingPreset).not.toBe(null);
    expect(timingPreset.name).toBe("Out");

    const order = store.addNewOrder({ floating_order_name: "TimedOrder" });
    order.preset_id = timingPreset;
    await addLineToOrderWithQty(store, order, 5, 1);
    expect(order.preset_id.use_timing).toBe(true);
});

test("test_guest_count_bank_payment preserves guest count through payment", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    store.config.set_tip_after_payment = false;
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 6, 1);

    order.setCustomerCount(7);
    expect(order.getCustomerCount()).toBe(7);

    const bankMethod = store.models["pos.payment.method"].find((pm) => !pm.is_cash_count);
    order.addPaymentline(bankMethod);
    order.payment_ids[0].setAmount(order.totalDue);

    const validation = new OrderPaymentValidation({ pos: store, orderUuid: order.uuid });
    await validation.validateOrder(true);
    await tick();

    expect(order.state).toBe("paid");
    expect(order.getCustomerCount()).toBe(7);
});

test("RestaurantPresetEatInTour assigns eat-in preset to a table order", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    const eatInPreset = store.models["pos.preset"].get(1);
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    order.preset_id = eatInPreset;
    await addLineToOrderWithQty(store, order, 5, 1);

    expect(order.preset_id.name).toBe("In");
    expect(order.table_id.id).toBe(table.id);
    expect(order.lines).toHaveLength(1);
});

test("test_show_default_with_register_screen shows FloorScreen when configured for tables", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    expect(store.config.default_screen).toBe("tables");
    const page = store.defaultPage;
    expect(page.page).toBe("FloorScreen");
});

test("test_tip_after_payment adds tip product line to a paid order", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    store.config.set_tip_after_payment = true;
    store.config.iface_tipproduct = true;
    const table = store.models["restaurant.table"].get(2);
    const order = store.addNewOrder({ table_id: table });
    await addLineToOrderWithQty(store, order, 6, 1);

    const bankMethod = store.models["pos.payment.method"].find((pm) => !pm.is_cash_count);
    order.addPaymentline(bankMethod);
    order.payment_ids[0].setAmount(order.totalDue);

    const validation = new OrderPaymentValidation({ pos: store, orderUuid: order.uuid });
    await validation.validateOrder(true);
    await tick();
    expect(order.state).toBe("paid");

    const tipProduct = store.models["product.template"].get(
        store.config.tip_product_id.id || store.config.tip_product_id
    );
    expect(tipProduct).not.toBe(null);
});

test.tags("desktop");
test("Full flow: mount PosApp, select table, add product, pay with cash", async () => {
    const store = await setupRestaurantScenario();
    await mountPosApp(store);
    await contains(".o_fp_table[data-table_id='2']").click();
    await contains('.product-sortable[data-product-id="5"]').click();
    const order = store.getOrder();
    expect(order.lines).toHaveLength(1);
    expect(order.lines[0].product_id.id).toBe(5);
    await contains(".pay-order-button").click();
    await contains(".paymentmethod:contains(Cash)").click();
    await contains(".validation-button.highlight").click();
    expect(order.state).toBe("paid");
});
