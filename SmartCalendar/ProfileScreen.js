import { StyleSheet, Text, View, Pressable, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Entypo from '@expo/vector-icons/Entypo';

export default function ProfileScreen(){
    return(
        <View style={styles.container}>
            <Text style={styles.title}>Profile</Text>

            <View style={styles.profilePicture}>
                <Image
                    source={require('./default_profile_image.png')}
                    style={styles.image}
                />
            </View>

            <Text>Name LastName</Text>
            <Text>Username: @username</Text>
            <Text>Email: email@email.com</Text>

            <View style={styles.line}/>

            <Pressable style={styles.button}>
                <Ionicons name={'person-outline'} size={35}/>
                <Text style={styles.buttonText}>Edit Profile</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable style={styles.button}>
                <Ionicons name={'settings-outline'} size={35}/>
                <Text style={styles.buttonText}>Settings</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable style={styles.button}>
                <Entypo name="log-out" size={35}/>
                <Text style={styles.buttonText}>Log Out</Text>
            </Pressable>

            <View style={styles.line}/>

            <Pressable>
                <Text>Delete Account</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },

  title: {
    fontSize: 25,
    fontWeight: 'bold',
  },

  profilePicture: {
    margin: 10,
    overflow: 'hidden',
    width: 150,
    height: 150,
    borderRadius: '50%',
    
  },

  image: {
    width: '100%',
    height:'100%',
    objectFit: 'fill',
  },

  line: {
        height: 2,
        backgroundColor: 'grey',
        width: '100%',
    },

    button: {
        //backgroundColor: 'grey',
        padding: 10,
        //borderRadius: 10,
        margin: 10,
        width: '100%',
        height: 70,
        alignItems: 'center',
        // justifyContent: 'center',
        flexDirection: 'row'
    },

    buttonText: {
        fontSize: 30,
        marginLeft: 15,
    },

});