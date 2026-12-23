#include <QSignalSpy>
#include <QTcpServer>
#include <QTemporaryFile>
#include <QtTest>

#include "uploader.h"

class TestUploader : public QObject {
    Q_OBJECT

private slots:
    void errorHasText()
    {
        // a free local port that refuses the connection
        QTcpServer server;
        QVERIFY(server.listen(QHostAddress::LocalHost));
        quint16 port = server.serverPort();
        server.close();

        QTemporaryFile file;
        QVERIFY(file.open());
        file.write("results");
        file.close();

        Uploader uploader;
        QSignalSpy finished(&uploader, &Uploader::uploadFinished);
        uploader.sendFile(QUrl(QString("http://127.0.0.1:%1/competitionFilesAjax.php").arg(port)), file.fileName(), 1, "key");
        QVERIFY(finished.wait(10000));
        QCOMPARE(uploader.errorCode(), int(QNetworkReply::ConnectionRefusedError));
        QCOMPARE(uploader.errorMessage(), QString("Connection Refused"));
    }

    void abortBeforeSend()
    {
        Uploader uploader;
        uploader.abortLastReply();
    }
};

QTEST_GUILESS_MAIN(TestUploader)
#include "tst_uploader.moc"
