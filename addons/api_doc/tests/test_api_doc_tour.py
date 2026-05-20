from odoo.tests import HttpCase, tagged


@tagged('-at_install', 'post_install')
class TestApiDocTour(HttpCase):

    def test_api_doc_simple_start(self):
        wait_for_app_to_load = "document.querySelector('.o-doc-sidebar-content div a') !== null"

        test_script = """
            try {
                document.querySelector('.o-doc-sidebar-content div a');
                console.log('test successful');
            } catch (error) {
                console.error("Test Failed: ", error);
            }
        """

        self.browser_js(
            url_path="/doc",
            code=test_script,
            ready=wait_for_app_to_load,
            login="admin",
        )
